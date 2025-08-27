import os
import json
import logging
from flask import Flask, render_template, request, jsonify, send_from_directory
from flask_cors import CORS
from werkzeug.utils import secure_filename
import fitz  # PyMuPDF for PDF processing
from typing import List, Dict, Any, Tuple
import hashlib
from dataclasses import dataclass, asdict
import numpy as np
import os


# LangChain imports
from langchain.text_splitter import RecursiveCharacterTextSplitter
from langchain_openai import OpenAIEmbeddings, ChatOpenAI
from langchain.vectorstores import FAISS
from langchain.schema import Document
from langchain.chains import RetrievalQA
from langchain.prompts import PromptTemplate

# Configure logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

app = Flask(__name__)
CORS(app)

# Configuration
app.config['UPLOAD_FOLDER'] = 'uploads'
app.config['MAX_CONTENT_LENGTH'] = 16 * 1024 * 1024  # 16MB max file size
app.config['ALLOWED_EXTENSIONS'] = {'pdf'}

# Create necessary directories
os.makedirs(app.config['UPLOAD_FOLDER'], exist_ok=True)
os.makedirs('static', exist_ok=True)
os.makedirs('templates', exist_ok=True)
os.makedirs('document_metadata', exist_ok=True)

# OpenAI Configuration (loaded from environment or .env)
try:
    from dotenv import load_dotenv
    load_dotenv()
except Exception:
    pass

OPENAI_API_KEY = os.getenv("OPENAI_API_KEY")
if not OPENAI_API_KEY:
    raise RuntimeError("OPENAI_API_KEY not set")

# Initialize OpenAI components
embeddings = OpenAIEmbeddings()
llm = ChatOpenAI(temperature=0, model_name="gpt-4")

@dataclass
class BoundingBox:
    """Represents a bounding box for text in PDF"""
    x0: float
    y0: float
    x1: float
    y1: float
    page: int
    text: str
    chunk_id: str = ""

@dataclass
class Citation:
    """Represents a citation linking text to source"""
    text: str
    source_doc: str
    page: int
    bounding_boxes: List[Dict]
    confidence: float
    chunk_id: str

class PDFProcessor:
    """Handles PDF processing with OCR and bounding box extraction"""
    
    def __init__(self, pdf_path: str):
        self.pdf_path = pdf_path
        self.doc = fitz.open(pdf_path)
        self.doc_id = self._generate_doc_id()
        self.bounding_boxes = []
        self.text_chunks = []
        
    def _generate_doc_id(self) -> str:
        return hashlib.md5(self.pdf_path.encode()).hexdigest()[:8]

    
    def extract_text_with_bbox(self) -> List[BoundingBox]:
        """Extract text with bounding boxes from PDF"""
        bounding_boxes = []
        
        for page_num, page in enumerate(self.doc):
            # Get text with position information
            text_instances = page.get_text("dict")
            
            for block in text_instances.get("blocks", []):
                if block.get("type") == 0:  # Text block
                    for line in block.get("lines", []):
                        for span in line.get("spans", []):
                            bbox = BoundingBox(
                                x0=span["bbox"][0],
                                y0=span["bbox"][1],
                                x1=span["bbox"][2],
                                y1=span["bbox"][3],
                                page=page_num,
                                text=span.get("text", "")
                            )
                            bounding_boxes.append(bbox)
        
        self.bounding_boxes = bounding_boxes
        return bounding_boxes
    
    def create_chunks_with_mapping(self, chunk_size: int = 500) -> List[Document]:
        """Create text chunks while maintaining bbox mapping"""
        # Concatenate all text with position tracking
        full_text = ""
        char_to_bbox = {}
        current_pos = 0
        
        for bbox in self.bounding_boxes:
            text = bbox.text
            text_len = len(text)
            
            # Map character positions to bounding boxes
            for i in range(text_len):
                char_to_bbox[current_pos + i] = bbox
            
            full_text += text + " "
            current_pos += text_len + 1
        
        # Split text into chunks
        text_splitter = RecursiveCharacterTextSplitter(
            chunk_size=chunk_size,
            chunk_overlap=50,
            length_function=len,
        )
        
        chunks = text_splitter.split_text(full_text)
        documents = []
        
        for idx, chunk in enumerate(chunks):
            chunk_id = f"{self.doc_id}_chunk_{idx}"
            
            # Find bounding boxes for this chunk
            chunk_start = full_text.find(chunk)
            chunk_end = chunk_start + len(chunk)
            
            chunk_bboxes = []
            seen_bboxes = set()
            
            for pos in range(chunk_start, min(chunk_end, len(char_to_bbox))):
                if pos in char_to_bbox:
                    bbox = char_to_bbox[pos]
                    bbox_key = (bbox.x0, bbox.y0, bbox.x1, bbox.y1, bbox.page)
                    if bbox_key not in seen_bboxes:
                        seen_bboxes.add(bbox_key)
                        chunk_bboxes.append({
                            "x0": bbox.x0,
                            "y0": bbox.y0,
                            "x1": bbox.x1,
                            "y1": bbox.y1,
                            "page": bbox.page,
                            "text": bbox.text
                        })
            
            # Create document with metadata
            doc = Document(
                page_content=chunk,
                metadata={
                    "source": os.path.basename(self.pdf_path),
                    "chunk_id": chunk_id,
                    "page": chunk_bboxes[0]["page"] if chunk_bboxes else 0,
                    "bounding_boxes": chunk_bboxes[:10]  # Limit to first 10 boxes
                }
            )
            documents.append(doc)
        
        return documents
    
    def save_metadata(self):
        """Save document metadata and bounding boxes"""
        metadata = {
            "doc_id": self.doc_id,
            "filename": os.path.basename(self.pdf_path),
            "total_pages": len(self.doc),
            "bounding_boxes": [asdict(bbox) for bbox in self.bounding_boxes[:1000]]  # Limit for file size
        }
        
        metadata_path = os.path.join("document_metadata", f"{self.doc_id}.json")
        with open(metadata_path, 'w') as f:
            json.dump(metadata, f, indent=2)
        
        return metadata_path

class CitationRAG:
    """RAG system with citation tracking"""
    
    def __init__(self):
        self.vector_store = None
        self.documents = []
        self.metadata_cache = {}
    
    def add_documents(self, documents: List[Document]):
        """Add documents to vector store"""
        self.documents.extend(documents)
        
        if self.vector_store is None:
            self.vector_store = FAISS.from_documents(documents, embeddings)
        else:
            self.vector_store.add_documents(documents)
    
    def query_with_citations(self, query: str, k: int = 4) -> Dict[str, Any]:
        """Query the system and return answer with citations"""
        if not self.vector_store:
            return {"error": "No documents loaded"}
        
        # Retrieve relevant chunks
        relevant_docs = self.vector_store.similarity_search_with_score(query, k=k)
        
        # Prepare context with chunk tracking
        context_parts = []
        chunk_mapping = {}
        
        for idx, (doc, score) in enumerate(relevant_docs):
            chunk_id = doc.metadata.get("chunk_id", f"chunk_{idx}")
            context_parts.append(f"[{chunk_id}] {doc.page_content}")
            chunk_mapping[chunk_id] = {
                "content": doc.page_content,
                "metadata": doc.metadata,
                "relevance_score": float(1 / (1 + score))  # Convert distance to similarity
            }
        
        context = "\n\n".join(context_parts)
        
        # Create prompt with citation instructions
        prompt = f"""You are a helpful assistant that answers questions based on the provided context.
When answering, you MUST cite the specific chunks used by including [chunk_id] references.
For example: "According to the document [chunk_0], the answer is..."

Context:
{context}

Question: {query}

Answer with citations:"""
        
        # Get response from LLM
        response = llm.predict(prompt)
        
        # Extract citations from response
        citations = self._extract_citations(response, chunk_mapping)
        
        return {
            "query": query,
            "answer": response,
            "citations": citations,
            "chunks_used": chunk_mapping
        }
    
    def _extract_citations(self, response: str, chunk_mapping: Dict) -> List[Dict]:
        """Extract citation information from LLM response"""
        citations = []
        
        for chunk_id, chunk_info in chunk_mapping.items():
            if f"[{chunk_id}]" in response:
                # Find the cited text around the chunk reference
                import re
                pattern = rf"([^.]*\[{chunk_id}\][^.]*\.)"
                matches = re.findall(pattern, response)
                
                for match in matches:
                    citation = Citation(
                        text=match.replace(f"[{chunk_id}]", "").strip(),
                        source_doc=chunk_info["metadata"].get("source", ""),
                        page=chunk_info["metadata"].get("page", 0),
                        bounding_boxes=chunk_info["metadata"].get("bounding_boxes", []),
                        confidence=chunk_info["relevance_score"],
                        chunk_id=chunk_id
                    )
                    citations.append(asdict(citation))
        
        return citations

# Global RAG system instance
rag_system = CitationRAG()

def allowed_file(filename):
    return '.' in filename and filename.rsplit('.', 1)[1].lower() in app.config['ALLOWED_EXTENSIONS']

@app.route('/')
def index():
    """Serve the main interface"""
    return render_template('index.html')

@app.route('/upload', methods=['POST'])
def upload_file():
    """Handle PDF file upload and processing"""
    try:
        if 'file' not in request.files:
            return jsonify({"error": "No file provided"}), 400
        
        file = request.files['file']
        
        if file.filename == '':
            return jsonify({"error": "No file selected"}), 400
        
        if file and allowed_file(file.filename):
            filename = secure_filename(file.filename)
            filepath = os.path.join(app.config['UPLOAD_FOLDER'], filename)
            file.save(filepath)
            
            # Process PDF
            processor = PDFProcessor(filepath)
            processor.extract_text_with_bbox()
            documents = processor.create_chunks_with_mapping()
            metadata_path = processor.save_metadata()
            
            # Add to RAG system
            rag_system.add_documents(documents)
            
            return jsonify({
                "status": "success",
                "filename": filename,
                "doc_id": processor.doc_id,
                "chunks_created": len(documents),
                "pages": len(processor.doc)
            })
        
        return jsonify({"error": "Invalid file type"}), 400
        
    except Exception as e:
        logger.error(f"Upload error: {str(e)}")
        return jsonify({"error": str(e)}), 500

@app.route('/query', methods=['POST'])
def query():
    """Handle user queries"""
    try:
        data = request.json
        user_query = data.get('query', '')
        
        if not user_query:
            return jsonify({"error": "No query provided"}), 400
        
        # Get answer with citations
        result = rag_system.query_with_citations(user_query)
        
        return jsonify(result)
        
    except Exception as e:
        logger.error(f"Query error: {str(e)}")
        return jsonify({"error": str(e)}), 500

@app.route('/document/<doc_id>')
def get_document_metadata(doc_id):
    """Get document metadata including bounding boxes"""
    try:
        metadata_path = os.path.join("document_metadata", f"{doc_id}.json")
        
        if not os.path.exists(metadata_path):
            return jsonify({"error": "Document not found"}), 404
        
        with open(metadata_path, 'r') as f:
            metadata = json.load(f)
        
        return jsonify(metadata)
        
    except Exception as e:
        logger.error(f"Metadata error: {str(e)}")
        return jsonify({"error": str(e)}), 500

@app.route('/static/<path:path>')
def send_static(path):
    """Serve static files"""
    return send_from_directory('static', path)

if __name__ == '__main__':
    app.run(debug=True, port=5000)