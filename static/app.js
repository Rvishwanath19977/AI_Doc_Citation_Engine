// Citation System Frontend JavaScript
class CitationSystem {
    constructor() {
        this.documents = [];
        this.currentDocument = null;
        this.currentPage = 1;
        this.totalPages = 0;
        this.citations = [];
        this.pdfDoc = null;
        
        this.initializeElements();
        this.attachEventListeners();
    }
    
    initializeElements() {
        // Upload elements
        this.uploadArea = document.getElementById('uploadArea');
        this.fileInput = document.getElementById('fileInput');
        this.uploadStatus = document.getElementById('uploadStatus');
        
        // Document list
        this.documentsList = document.getElementById('documentsList');
        
        // Query elements
        this.queryInput = document.getElementById('queryInput');
        this.submitButton = document.getElementById('submitQuery');
        
        // Result elements
        this.answerContent = document.getElementById('answerContent');
        this.citationsList = document.getElementById('citationsList');
        
        // PDF Viewer elements
        this.pdfCanvas = document.getElementById('pdfCanvas');
        this.boundingBoxOverlay = document.getElementById('boundingBoxOverlay');
        this.prevPageBtn = document.getElementById('prevPage');
        this.nextPageBtn = document.getElementById('nextPage');
        this.pageInfo = document.getElementById('pageInfo');
        
        // Modal
        this.modal = document.getElementById('citationModal');
        this.modalClose = this.modal.querySelector('.close');
        this.citationDetails = document.getElementById('citationDetails');
    }
    
    attachEventListeners() {
        // Upload handlers
        this.uploadArea.addEventListener('click', () => this.fileInput.click());
        this.uploadArea.addEventListener('dragover', this.handleDragOver.bind(this));
        this.uploadArea.addEventListener('dragleave', this.handleDragLeave.bind(this));
        this.uploadArea.addEventListener('drop', this.handleDrop.bind(this));
        this.fileInput.addEventListener('change', this.handleFileSelect.bind(this));
        
        // Query handlers
        this.submitButton.addEventListener('click', this.submitQuery.bind(this));
        this.queryInput.addEventListener('keypress', (e) => {
            if (e.key === 'Enter' && e.shiftKey) {
                this.submitQuery();
            }
        });
        
        // PDF viewer controls
        this.prevPageBtn.addEventListener('click', () => this.changePage(-1));
        this.nextPageBtn.addEventListener('click', () => this.changePage(1));
        
        // Modal handlers
        this.modalClose.addEventListener('click', () => this.closeModal());
        window.addEventListener('click', (e) => {
            if (e.target === this.modal) {
                this.closeModal();
            }
        });
    }
    
    // File Upload Handlers
    handleDragOver(e) {
        e.preventDefault();
        this.uploadArea.classList.add('dragover');
    }
    
    handleDragLeave(e) {
        e.preventDefault();
        this.uploadArea.classList.remove('dragover');
    }
    
    handleDrop(e) {
        e.preventDefault();
        this.uploadArea.classList.remove('dragover');
        
        const files = e.dataTransfer.files;
        if (files.length > 0) {
            this.uploadFile(files[0]);
        }
    }
    
    handleFileSelect(e) {
        const file = e.target.files[0];
        if (file) {
            this.uploadFile(file);
        }
    }
    
    async uploadFile(file) {
        if (!file.type.includes('pdf')) {
            this.showUploadStatus('Only PDF files are allowed', 'error');
            return;
        }
        
        if (file.size > 16 * 1024 * 1024) {
            this.showUploadStatus('File size exceeds 16MB limit', 'error');
            return;
        }
        
        const formData = new FormData();
        formData.append('file', file);
        
        this.showUploadStatus('Uploading and processing document...', 'info');
        
        try {
            const response = await fetch('/upload', {
                method: 'POST',
                body: formData
            });
            
            const result = await response.json();
            
            if (response.ok) {
                this.showUploadStatus(`Successfully processed: ${result.filename}`, 'success');
                this.addDocumentToList(result);
                this.submitButton.disabled = false;
                
                // Load PDF for viewing
                this.loadPDFForViewing(file);
            } else {
                this.showUploadStatus(result.error || 'Upload failed', 'error');
            }
        } catch (error) {
            this.showUploadStatus('Upload failed: ' + error.message, 'error');
        }
    }
    
    showUploadStatus(message, type) {
        this.uploadStatus.textContent = message;
        this.uploadStatus.className = `upload-status ${type}`;
        this.uploadStatus.style.display = 'block';
        
        if (type === 'success') {
            setTimeout(() => {
                this.uploadStatus.style.display = 'none';
            }, 5000);
        }
    }
    
    addDocumentToList(docInfo) {
        this.documents.push(docInfo);
        this.currentDocument = docInfo;
        
        const docItem = document.createElement('div');
        docItem.className = 'document-item';
        docItem.innerHTML = `
            <div class="document-info">
                <div class="document-name">📄 ${docInfo.filename}</div>
                <div class="document-meta">
                    ${docInfo.pages} pages | ${docInfo.chunks_created} chunks
                </div>
            </div>
        `;
        
        if (this.documentsList.querySelector('.empty-state')) {
            this.documentsList.innerHTML = '';
        }
        
        this.documentsList.appendChild(docItem);
    }
    
    // Query Handling
    async submitQuery() {
        const query = this.queryInput.value.trim();
        
        if (!query) {
            alert('Please enter a query');
            return;
        }
        
        if (this.documents.length === 0) {
            alert('Please upload a document first');
            return;
        }
        
        // Show loading state
        this.submitButton.disabled = true;
        this.submitButton.querySelector('.btn-text').textContent = 'Processing...';
        this.submitButton.querySelector('.loading-spinner').style.display = 'inline-block';
        
        try {
            const response = await fetch('/query', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({ query })
            });
            
            const result = await response.json();
            
            if (response.ok) {
                this.displayResults(result);
            } else {
                alert('Query failed: ' + (result.error || 'Unknown error'));
            }
        } catch (error) {
            alert('Query failed: ' + error.message);
        } finally {
            // Reset button state
            this.submitButton.disabled = false;
            this.submitButton.querySelector('.btn-text').textContent = 'Submit Query';
            this.submitButton.querySelector('.loading-spinner').style.display = 'none';
        }
    }
    
    displayResults(result) {
        // Display answer with highlighted citations
        this.displayAnswer(result.answer);
        
        // Display citations
        this.displayCitations(result.citations);
        
        // Store citations for reference
        this.citations = result.citations;
    }
    
    displayAnswer(answer) {
        // Process answer to make citation references clickable
        let processedAnswer = answer.replace(/\[chunk_(\d+)\]/g, (match, chunkId) => {
            return `<span class="citation-ref" data-chunk="chunk_${chunkId}">[${chunkId}]</span>`;
        });
        
        this.answerContent.innerHTML = `
            <div class="answer-text">${processedAnswer}</div>
        `;
        
        // Add click handlers to citation references
        this.answerContent.querySelectorAll('.citation-ref').forEach(ref => {
            ref.addEventListener('click', () => {
                const chunkId = ref.dataset.chunk;
                this.highlightCitation(chunkId);
            });
        });
    }
    
    displayCitations(citations) {
        if (!citations || citations.length === 0) {
            this.citationsList.innerHTML = '<p class="empty-state">No citations found</p>';
            return;
        }
        
        this.citationsList.innerHTML = '';
        
        citations.forEach((citation, index) => {
            const citationItem = document.createElement('div');
            citationItem.className = 'citation-item';
            citationItem.dataset.citationIndex = index;
            
            const confidenceClass = citation.confidence > 0.7 ? 'high' : 
                                   citation.confidence > 0.4 ? 'medium' : 'low';
            
            citationItem.innerHTML = `
                <div class="citation-text">${citation.text}</div>
                <div class="citation-meta">
                    <span class="citation-source">📄 ${citation.source_doc}</span>
                    <span class="citation-page">📃 Page ${citation.page + 1}</span>
                    <span class="citation-confidence">
                        <span class="confidence-badge ${confidenceClass}">
                            ${Math.round(citation.confidence * 100)}%
                        </span>
                    </span>
                </div>
            `;
            
            citationItem.addEventListener('click', () => {
                this.showCitationDetail(citation);
                this.highlightBoundingBoxes(citation.bounding_boxes);
                if (citation.page !== undefined) {
                    this.goToPage(citation.page + 1);
                }
            });
            
            this.citationsList.appendChild(citationItem);
        });
    }
    
    highlightCitation(chunkId) {
        const citation = this.citations.find(c => c.chunk_id === chunkId);
        if (citation) {
            this.showCitationDetail(citation);
            this.highlightBoundingBoxes(citation.bounding_boxes);
            if (citation.page !== undefined) {
                this.goToPage(citation.page + 1);
            }
        }
    }
    
    showCitationDetail(citation) {
        this.citationDetails.innerHTML = `
            <h4>Citation Information</h4>
            <p><strong>Text:</strong> ${citation.text}</p>
            <p><strong>Source:</strong> ${citation.source_doc}</p>
            <p><strong>Page:</strong> ${citation.page + 1}</p>
            <p><strong>Confidence:</strong> ${Math.round(citation.confidence * 100)}%</p>
            <p><strong>Chunk ID:</strong> ${citation.chunk_id}</p>
            ${citation.bounding_boxes && citation.bounding_boxes.length > 0 ? 
                `<p><strong>Bounding Boxes:</strong> ${citation.bounding_boxes.length} text regions</p>` : ''}
        `;
        
        this.modal.style.display = 'block';
    }
    
    closeModal() {
        this.modal.style.display = 'none';
    }
    
    // PDF Viewing
    async loadPDFForViewing(file) {
        const fileReader = new FileReader();

        fileReader.onload = async (e) => {
            const typedarray = new Uint8Array(e.target.result);

            const loadingTask = pdfjsLib.getDocument({ data: typedarray });
            this.pdfDoc = await loadingTask.promise;
            this.totalPages = this.pdfDoc.numPages;
            this.currentPage = 1;
            this.updatePageInfo();
            this.renderPDFPage();
        };

        fileReader.readAsArrayBuffer(file);
    }

    
    async renderPDFPage() {
        const page = await this.pdfDoc.getPage(this.currentPage);
        const viewport = page.getViewport({ scale: 1.5 });

        // Save viewport for accurate bbox scaling later
        this.currentViewport = viewport;

        const canvas = this.pdfCanvas;
        const context = canvas.getContext('2d');
        canvas.height = viewport.height;
        canvas.width = viewport.width;

        const renderContext = {
            canvasContext: context,
            viewport: viewport
        };

        await page.render(renderContext).promise;

        // Highlight bounding boxes
        this.highlightBoundingBoxes(
            this.citations.flatMap(c => c.bounding_boxes || [])
        );
    }

    
    wrapText(context, text, x, y, maxWidth, lineHeight) {
        const words = text.split(' ');
        let line = '';
        
        for (let n = 0; n < words.length; n++) {
            const testLine = line + words[n] + ' ';
            const metrics = context.measureText(testLine);
            const testWidth = metrics.width;
            
            if (testWidth > maxWidth && n > 0) {
                context.fillText(line, x, y);
                line = words[n] + ' ';
                y += lineHeight;
            } else {
                line = testLine;
            }
        }
        context.fillText(line, x, y);
    }
    
    highlightBoundingBoxes(boundingBoxes) {
        if (!boundingBoxes || boundingBoxes.length === 0) return;
        
        // Clear existing highlights
        this.boundingBoxOverlay.innerHTML = '';
        
        // Add new highlights
        boundingBoxes.forEach(bbox => {
            if (bbox.page === this.currentPage - 1) {
                const highlight = document.createElement('div');
                highlight.className = 'bbox-highlight';
                
                // Scale coordinates to canvas size
                const scaleX = this.pdfCanvas.width / this.currentViewport.viewBox[2];
                const scaleY = this.pdfCanvas.height / this.currentViewport.viewBox[3];

                
                highlight.style.left = `${bbox.x0 * scaleX}px`;
                highlight.style.top = `${bbox.y0 * scaleY}px`;
                highlight.style.width = `${(bbox.x1 - bbox.x0) * scaleX}px`;
                highlight.style.height = `${(bbox.y1 - bbox.y0) * scaleY}px`;
                
                this.boundingBoxOverlay.appendChild(highlight);
            }
        });
    }
    
    changePage(delta) {
        const newPage = this.currentPage + delta;
        if (newPage >= 1 && newPage <= this.totalPages) {
            this.currentPage = newPage;
            this.updatePageInfo();
            this.renderPDFPage();
        }
    }
    
    goToPage(pageNum) {
        if (pageNum >= 1 && pageNum <= this.totalPages) {
            this.currentPage = pageNum;
            this.updatePageInfo();
            this.renderPDFPage();
        }
    }
    
    updatePageInfo() {
        this.pageInfo.textContent = `Page ${this.currentPage} / ${this.totalPages}`;
        this.prevPageBtn.disabled = this.currentPage === 1;
        this.nextPageBtn.disabled = this.currentPage === this.totalPages;
    }
}

// Initialize the system when DOM is ready
document.addEventListener('DOMContentLoaded', () => {
    window.citationSystem = new CitationSystem();
});