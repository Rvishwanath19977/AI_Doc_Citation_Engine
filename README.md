# AI Doc Citation Engine

A Flask + PDF.js application that allows users to upload PDF documents, ask natural language questions, and receive AI-generated answers with **precise citations** linked back to the original source. Citations are displayed as **clickable references** with highlighted bounding boxes inside the document preview, ensuring **trust, auditability, and verification**.

---

## Features
- **PDF Upload & Parsing** – supports multi-page PDFs (max 16MB).  
- **Text Extraction with Bounding Boxes** – powered by PyMuPDF.  
- **Chunking & Embedding** – uses LangChain + FAISS for semantic search.  
- **LLM Integration** – answers generated via OpenAI `ChatOpenAI` (GPT-4).  
- **Citation Tracking** – inline `[chunk_id]` references in answers.  
- **Visual Highlighting** – bounding boxes drawn directly on PDF preview (via PDF.js).  
- **Modern Frontend** – responsive UI with query input, answer section, citations list, and interactive PDF viewer.  

---

## Tech Stack

- **Backend:** Flask, Python, LangChain, FAISS, PyMuPDF  
- **Frontend:** HTML, CSS, JavaScript, PDF.js  
- **LLM & Embeddings:** OpenAI GPT-4, `OpenAIEmbeddings`  
- **Other:** dotenv (for environment config), dataclasses, logging  

---

## Getting Started

### 1. Clone the Repository
```bash
git clone https://github.com/Rvishwanath19977/AI_Doc_Citation_Engine.git
cd AI_Doc_Citation_Engine
```
---

### 2. Create a Virtual Environment
```bash
python -m venv venv
.\venv\Scripts\activate   # Windows
source venv/bin/activate  # Mac/Linux
```
---

### 3. Install Dependencies
```bash
pip install -r requirements.txt
```
---

### 4. Set Up Environment Variables

Create a `.env` file in the project root:

```bash
OPENAI_API_KEY=sk-your-key-here
```
⚠️ Never commit your .env file – it’s already listed in .gitignore.

---

### 5. Run the App
```bash
python app.py
```
Visit: http://127.0.0.1:5000

---

### 📂 Project Structure

```text
AI_Doc_Citation_Engine/
├── app.py                  # Flask backend
├── requirements.txt        # Python dependencies
├── .gitignore              # Ignore venv, .env, caches
├── README.md               # Project documentation
├── templates/
│   └── index.html          # Main UI template
├── static/
│   ├── app.js              # Frontend logic
│   └── styles.css          # Styling
├── uploads/                # Uploaded PDFs (gitignored)
├── document_metadata/      # Stored bounding box metadata (gitignored)
└── .env                    # Local secrets (not in repo)
```

---

### Usage Flow
1. **Upload a PDF document**  
2. **Enter a natural language query**  
3. The system will:  
   - Extract text + bounding boxes  
   - Split into chunks & embed into FAISS  
   - Retrieve relevant chunks  
   - Generate an answer with inline `[chunk_id]` references  
4. **Citations appear** in the side panel + clickable bounding boxes in the PDF viewer  

---

### Security
- API keys and credentials are stored in `.env` (never in code).  
- Secrets are protected by **GitHub Push Protection**.  
- Rotate old keys immediately if they are ever accidentally committed.  

---

### Future Improvements
- Modular **Flask Blueprints** for routes (`/upload`, `/query`, `/documents`)  
- **Dockerisation** for easier deployment  
- **Multi-user session support** with isolated FAISS indexes  
- Support for additional document types (Word, Excel, etc.)  
- Integration with cloud storage (**S3, Azure Blob, GCS**)  

---

### Screenshots

#### Screenshot 1: Empty State Before Query
Displays the clean initial interface with any loaded documents (if already uploaded), an empty query input, and the document preview — before any question has been asked.  
<img width="940" height="539" alt="image" src="https://github.com/user-attachments/assets/f46f99aa-886a-46bb-a144-28f0f1d6c01e" />

#### Screenshot 2: Uploading a Document
Shows the PDF being uploaded successfully, with the document appearing in the **Loaded Documents** and **Document Preview** panel, ready for querying.  
<img width="940" height="540" alt="image" src="https://github.com/user-attachments/assets/a05e8789-297e-4fbf-ba1d-62ab97a20564" />  
<img width="940" height="535" alt="image" src="https://github.com/user-attachments/assets/449d9526-0b62-46eb-b8df-1b555b6ed4e6" />

#### Screenshot 3: Submitting a Query
Shows the user asking *“whats the company?”* in the query box, with the document preview visible on the right – generating the answer and citations above.  
<img width="940" height="536" alt="image" src="https://github.com/user-attachments/assets/fd7add2a-24ed-4ec4-bc72-4f84143c7c7c" />

#### Screenshot 4: Citation Confidence Highlight
Displays a citation with a **65% confidence badge**, demonstrating how the system grades and communicates retrieval confidence to the user.  
<img width="940" height="536" alt="image" src="https://github.com/user-attachments/assets/f7619fe8-72a4-437f-8e73-ac0f732e1f44" />

#### Screenshot 5: Citation Highlight Overlay
Displays bounding boxes directly over the relevant text in the PDF, highlighting the precise passage used for the answer.  
<img width="940" height="521" alt="image" src="https://github.com/user-attachments/assets/9eebc77a-b378-4c16-8942-d9003e2f1596" />

#### Screenshot 6: Citation Details Modal
Shows the popup modal with full citation details — text snippet, source document, page number, confidence score, chunk ID, and bounding box count.  
<img width="940" height="515" alt="image" src="https://github.com/user-attachments/assets/ed3a122b-75ba-4cd4-aff5-c7ce9f10b1c1" />

#### Screenshot 7: Submitting Another Test Query
Shows the user asking *“what are the assumptions?”* in the query box, with the document preview visible on the right – generating the answer and citations above.  
<img width="940" height="539" alt="image" src="https://github.com/user-attachments/assets/2e606a19-b0f9-4dd5-a98a-ab47af468822" />

#### Screenshot 8: Citation Confidence Highlight – Second Test Query
Displays a citation with a **72% confidence badge**, demonstrating how the system grades and communicates retrieval confidence to the user.  
<img width="940" height="539" alt="image" src="https://github.com/user-attachments/assets/8ed5bfaa-7d1f-41ac-bc2e-63061ac9e1ac" />

#### Screenshot 9: Citation Highlight Overlay – Second Test Query
Displays bounding boxes directly over the relevant text in the PDF, highlighting the precise passage used for the answer.  
<img width="940" height="538" alt="image" src="https://github.com/user-attachments/assets/b1fe847f-7d57-4f64-a3e5-04b51773adf2" />

#### Screenshot 10: Citation Details Modal – Second Test Query
Shows the popup modal with full citation details — text snippet, source document, page number, confidence score, chunk ID, and bounding box count.  
<img width="940" height="537" alt="image" src="https://github.com/user-attachments/assets/4b15d2e0-8632-4738-bd0e-305140c54e59" />

#### Screenshot 11: Citation Metadata Example
A typical citation payload returned by the backend includes:  
<img width="940" height="458" alt="image" src="https://github.com/user-attachments/assets/c7e06835-4098-43ff-b7db-601f117c6d2c" />

#### Screenshot 12: Example Chunk Metadata
<img width="940" height="161" alt="image" src="https://github.com/user-attachments/assets/09d36f81-98f6-431a-a729-e41f69d520c1" />

---

### 👤 Author
**Vishwanath Rajasekaran**  
📧 **Email:** rajasekaranvishwanath@gmail.com  


