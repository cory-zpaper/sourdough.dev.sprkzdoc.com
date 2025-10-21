import { useState, useEffect } from 'react'
import './App.css'

const API_URL = import.meta.env.VITE_API_URL || ''

function App() {
  const [pdfs, setPdfs] = useState([])
  const [loading, setLoading] = useState(true)
  const [uploading, setUploading] = useState(false)
  const [dragActive, setDragActive] = useState(false)
  const [error, setError] = useState(null)
  const [selectedPdf, setSelectedPdf] = useState(null)
  const [pdfUrl, setPdfUrl] = useState(null)

  // Fetch PDFs on mount
  useEffect(() => {
    fetchPDFs()
  }, [])

  const fetchPDFs = async () => {
    try {
      setLoading(true)
      setError(null)
      const response = await fetch(`${API_URL}/api/pdfs`)
      const data = await response.json()
      setPdfs(data.pdfs || [])
    } catch (err) {
      setError('Failed to fetch PDFs')
      console.error('Error fetching PDFs:', err)
    } finally {
      setLoading(false)
    }
  }

  const uploadFile = async (file) => {
    if (!file) return

    if (file.type !== 'application/pdf') {
      setError('Only PDF files are allowed')
      return
    }

    try {
      setUploading(true)
      setError(null)

      const formData = new FormData()
      formData.append('file', file)

      const response = await fetch(`${API_URL}/api/pdfs`, {
        method: 'POST',
        body: formData,
      })

      if (!response.ok) {
        throw new Error('Upload failed')
      }

      const result = await response.json()

      // Refresh the list
      await fetchPDFs()

    } catch (err) {
      setError('Failed to upload PDF')
      console.error('Error uploading PDF:', err)
    } finally {
      setUploading(false)
    }
  }

  const handleFileSelect = (e) => {
    const file = e.target.files?.[0]
    if (file) {
      uploadFile(file)
    }
  }

  const handleDrag = (e) => {
    e.preventDefault()
    e.stopPropagation()
    if (e.type === "dragenter" || e.type === "dragover") {
      setDragActive(true)
    } else if (e.type === "dragleave") {
      setDragActive(false)
    }
  }

  const handleDrop = (e) => {
    e.preventDefault()
    e.stopPropagation()
    setDragActive(false)

    const file = e.dataTransfer.files?.[0]
    if (file) {
      uploadFile(file)
    }
  }

  const deletePDF = async (id) => {
    if (!confirm('Are you sure you want to delete this PDF?')) return

    try {
      setError(null)
      const response = await fetch(`${API_URL}/api/pdfs/${id}`, {
        method: 'DELETE',
      })

      if (!response.ok) {
        throw new Error('Delete failed')
      }

      // Refresh the list
      await fetchPDFs()
    } catch (err) {
      setError('Failed to delete PDF')
      console.error('Error deleting PDF:', err)
    }
  }

  const selectPDF = async (pdf) => {
    try {
      setError(null)
      setSelectedPdf(pdf)

      // Fetch the download URL
      const response = await fetch(`${API_URL}/api/pdfs/${pdf.id}`)
      const data = await response.json()

      if (data.downloadUrl) {
        setPdfUrl(data.downloadUrl)
      }
    } catch (err) {
      setError('Failed to load PDF')
      console.error('Error loading PDF:', err)
    }
  }

  const downloadPDF = async (id, filename) => {
    try {
      setError(null)
      const response = await fetch(`${API_URL}/api/pdfs/${id}`)
      const data = await response.json()

      if (data.downloadUrl) {
        window.open(data.downloadUrl, '_blank')
      }
    } catch (err) {
      setError('Failed to get download URL')
      console.error('Error downloading PDF:', err)
    }
  }

  const formatFileSize = (bytes) => {
    if (bytes < 1024) return bytes + ' B'
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(2) + ' KB'
    return (bytes / (1024 * 1024)).toFixed(2) + ' MB'
  }

  const formatDate = (isoString) => {
    return new Date(isoString).toLocaleString()
  }

  return (
    <div className="app">
      <header className="header">
        <h1>PDF API Test Bed</h1>
        <p>Upload, view, and manage PDFs via the Sourdough API</p>
      </header>

      {error && (
        <div className="error-banner">
          {error}
          <button onClick={() => setError(null)} className="close-btn">×</button>
        </div>
      )}

      <div className="container">
        {/* Upload Section */}
        <section className="upload-section">
          <div
            className={`drop-zone ${dragActive ? 'drag-active' : ''} ${uploading ? 'uploading' : ''}`}
            onDragEnter={handleDrag}
            onDragLeave={handleDrag}
            onDragOver={handleDrag}
            onDrop={handleDrop}
          >
            {uploading ? (
              <div className="upload-status">
                <div className="spinner"></div>
                <p>Uploading...</p>
              </div>
            ) : (
              <>
                <div className="drop-zone-icon">📄</div>
                <h3>Drop PDF here or click to select</h3>
                <p>Only PDF files are allowed</p>
                <input
                  type="file"
                  accept="application/pdf"
                  onChange={handleFileSelect}
                  className="file-input"
                  id="file-upload"
                  disabled={uploading}
                />
                <label htmlFor="file-upload" className="file-label">
                  Choose File
                </label>
              </>
            )}
          </div>
        </section>

        {/* PDF List Section */}
        <section className="pdf-list-section">
          <div className="section-header">
            <h2>Stored PDFs ({pdfs.length})</h2>
            <button onClick={fetchPDFs} className="refresh-btn" disabled={loading}>
              {loading ? '⟳' : '↻'} Refresh
            </button>
          </div>

          {loading && pdfs.length === 0 ? (
            <div className="loading">Loading PDFs...</div>
          ) : pdfs.length === 0 ? (
            <div className="empty-state">
              <p>No PDFs uploaded yet</p>
              <p className="empty-hint">Upload your first PDF above</p>
            </div>
          ) : (
            <div className="pdf-grid">
              {pdfs.map((pdf) => (
                <div
                  key={pdf.id}
                  className={`pdf-card ${selectedPdf?.id === pdf.id ? 'selected' : ''}`}
                  onClick={() => selectPDF(pdf)}
                  style={{ cursor: 'pointer' }}
                >
                  <div className="pdf-icon">📕</div>
                  <div className="pdf-info">
                    <h3 className="pdf-filename">{pdf.filename}</h3>
                    <div className="pdf-meta">
                      <span>{formatFileSize(pdf.size)}</span>
                      <span>•</span>
                      <span>{formatDate(pdf.uploadedAt)}</span>
                    </div>
                    <div className="pdf-id">ID: {pdf.id}</div>
                    <div className="pdf-s3-location">
                      <span className="s3-label">S3:</span> {pdf.s3Key}
                    </div>
                  </div>
                  <div className="pdf-actions" onClick={(e) => e.stopPropagation()}>
                    <button
                      onClick={() => downloadPDF(pdf.id, pdf.filename)}
                      className="btn btn-primary"
                    >
                      Download
                    </button>
                    <button
                      onClick={() => deletePDF(pdf.id)}
                      className="btn btn-danger"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* PDF Viewer Section */}
        {selectedPdf && pdfUrl && (
          <section className="pdf-viewer-section">
            <div className="viewer-header">
              <h2>Viewing: {selectedPdf.filename}</h2>
              <button onClick={() => { setSelectedPdf(null); setPdfUrl(null); }} className="close-viewer-btn">
                Close Viewer
              </button>
            </div>
            <div className="viewer-container">
              <pdf-viewer
                pdf-url={pdfUrl}
                show-thumbnails="true"
                show-toolbar="true"
                zoom-percent="100"
              ></pdf-viewer>
            </div>
          </section>
        )}
      </div>
    </div>
  )
}

export default App
