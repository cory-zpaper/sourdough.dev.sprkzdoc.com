import { useState, useEffect, useRef } from 'react'
import './App.css'

const API_URL = import.meta.env.VITE_API_URL || ''

/**
 * TypeScript-style interface (JSDoc) for PDF metadata structure
 * @typedef {Object} PDFMetadata
 * @property {string} createdAt - ISO timestamp when metadata was created
 * @property {Object} metadata - The metadata object
 * @property {Object} metadata.summary - Summary of field assignments
 * @property {Object} metadata.summary.fieldsByRole - Count of fields by role
 * @property {number} metadata.summary.assignedFields - Total assigned fields
 * @property {number} metadata.summary.totalFields - Total form fields in PDF
 * @property {number} metadata.summary.totalStickers - Total stickers
 * @property {number} metadata.summary.unassignedFields - Total unassigned fields
 * @property {string} metadata.filename - Original filename
 * @property {Object} metadata.workflow - Workflow stage information
 * @property {string} metadata.workflow.currentStage - Current workflow stage
 * @property {Array} metadata.workflow.workflowStages - Array of workflow stages
 * @property {string} metadata.workflow.lastModified - Last modification timestamp
 * @property {Array} metadata.erxStickers - Array of eRx stickers
 * @property {Object} metadata.fieldAssignments - Map of field names to role assignments
 * @property {string} metadata.templateId - Template ID
 * @property {string} metadata.timestamp - Metadata creation timestamp
 * @property {string} updatedAt - ISO timestamp when metadata was last updated
 * @property {string} s3Key - S3 key for the PDF
 */

/**
 * Wrapper component for pdf-viewer that updates pdf-url and pdf-metadata attributes
 * @param {Object} props
 * @param {string} props.pdfUrl - URL to the PDF document
 * @param {PDFMetadata|null} props.pdfMetadata - Metadata for the PDF
 * @param {string} props.role - Role to filter form fields by (e.g., 'patient', 'erx')
 */
function PDFViewerWrapper({ pdfUrl, pdfMetadata, role = 'patient' }) {
  const viewerRef = useRef(null)

  console.log('🔄 PDFViewerWrapper render, pdfUrl:', pdfUrl?.substring(0, 100))
  console.log('🔄 PDFViewerWrapper render, pdfMetadata:', pdfMetadata ? 'present' : 'null')
  console.log('🔄 PDFViewerWrapper render, role:', role)

  // Create the element once on mount
  useEffect(() => {
    console.log('🏗️ Creating pdf-viewer element (once)')

    const viewer = document.createElement('pdf-viewer')
    viewer.setAttribute('show-thumbnails', 'true')
    viewer.setAttribute('show-toolbar', 'true')
    viewer.setAttribute('zoom-percent', '100')
    viewer.setAttribute('role', role)

    viewerRef.current = viewer

    // Append to DOM
    const container = document.querySelector('.pdf-viewer-mount-point')
    if (container) {
      container.appendChild(viewer)
    }

    console.log('✅ PDF viewer element created and mounted with role:', role)

    // Cleanup on unmount
    return () => {
      console.log('🧨 PDFViewerWrapper cleanup - removing element')
      if (viewerRef.current && viewerRef.current.parentNode) {
        viewerRef.current.parentNode.removeChild(viewerRef.current)
      }
      viewerRef.current = null
    }
  }, [role]) // Re-create if role changes

  // Update the pdf-url attribute when pdfUrl prop changes
  useEffect(() => {
    console.log('🎯 pdfUrl changed, updating attribute to:', pdfUrl?.substring(0, 100))

    if (viewerRef.current && pdfUrl) {
      console.log('📝 Setting pdf-url attribute via setAttribute')
      viewerRef.current.setAttribute('pdf-url', pdfUrl)
      console.log('✅ Attribute set successfully')
    } else {
      console.log('⚠️ Cannot set attribute - viewerRef or pdfUrl missing')
    }
  }, [pdfUrl]) // Run when pdfUrl changes

  // Update the pdf-metadata attribute when pdfMetadata prop changes
  useEffect(() => {
    console.log('📊 pdfMetadata changed:', pdfMetadata ? 'has metadata' : 'null')

    if (viewerRef.current) {
      if (pdfMetadata) {
        try {
          // Stringify the metadata object for the attribute
          const metadataJson = JSON.stringify(pdfMetadata)
          console.log('📝 Setting pdf-metadata attribute, length:', metadataJson.length)
          viewerRef.current.setAttribute('pdf-metadata', metadataJson)
          console.log('✅ pdf-metadata attribute set successfully')
        } catch (error) {
          console.error('❌ Error stringifying metadata:', error)
        }
      } else {
        // Remove the attribute if metadata is null
        console.log('🗑️ Removing pdf-metadata attribute')
        viewerRef.current.removeAttribute('pdf-metadata')
      }
    } else {
      console.log('⚠️ Cannot set pdf-metadata - viewerRef is null')
    }
  }, [pdfMetadata]) // Run when pdfMetadata changes

  return <div className="pdf-viewer-mount-point"></div>
}

function App() {
  const [pdfs, setPdfs] = useState([])
  const [loading, setLoading] = useState(true)
  const [uploading, setUploading] = useState(false)
  const [dragActive, setDragActive] = useState(false)
  const [error, setError] = useState(null)
  const [selectedPdf, setSelectedPdf] = useState(null)
  const [pdfUrl, setPdfUrl] = useState(null)
  const [pdfMetadata, setPdfMetadata] = useState(null)
  const [viewerKey, setViewerKey] = useState(0)
  const [metadataModal, setMetadataModal] = useState({ open: false, pdf: null })
  const [metadataText, setMetadataText] = useState('')
  const [metadataLoading, setMetadataLoading] = useState(false)
  const [metadataSaving, setMetadataSaving] = useState(false)
  const [metadataError, setMetadataError] = useState(null)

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
      console.log('📄 selectPDF called for:', pdf.filename, 'ID:', pdf.id)
      setError(null)
      setSelectedPdf(pdf)

      // Fetch the download URL
      console.log('🌐 Fetching download URL for PDF:', pdf.id)
      const response = await fetch(`${API_URL}/api/pdfs/${pdf.id}`)
      const data = await response.json()

      console.log('✅ Got response, downloadUrl exists:', !!data.downloadUrl)
      if (data.downloadUrl) {
        console.log('🔗 Setting pdfUrl to:', data.downloadUrl.substring(0, 100))
        setPdfUrl(data.downloadUrl)
      }

      // Fetch metadata for the PDF
      console.log('🌐 Fetching metadata for PDF:', pdf.id)
      try {
        const metadataResponse = await fetch(`${API_URL}/api/pdfs/${pdf.id}/metadata`)

        if (metadataResponse.ok) {
          const metadata = await metadataResponse.json()
          console.log('✅ Got metadata:', metadata)
          setPdfMetadata(metadata)
        } else if (metadataResponse.status === 404) {
          console.log('ℹ️ No metadata found for this PDF')
          setPdfMetadata(null)
        } else {
          console.warn('⚠️ Failed to fetch metadata, status:', metadataResponse.status)
          setPdfMetadata(null)
        }
      } catch (metadataErr) {
        console.warn('⚠️ Error fetching metadata (non-fatal):', metadataErr)
        setPdfMetadata(null)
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

  const openMetadataModal = async (pdf) => {
    setMetadataModal({ open: true, pdf })
    setMetadataText('')
    setMetadataError(null)
    setMetadataLoading(true)

    try {
      // Fetch existing metadata
      const response = await fetch(`${API_URL}/api/pdfs/${pdf.id}/metadata`)

      if (response.ok) {
        const data = await response.json()
        // Extract just the metadata field and format it nicely
        setMetadataText(JSON.stringify(data.metadata || {}, null, 2))
      } else if (response.status === 404) {
        // No metadata exists yet, start with empty object
        setMetadataText(JSON.stringify({}, null, 2))
      } else {
        throw new Error('Failed to fetch metadata')
      }
    } catch (err) {
      console.error('Error fetching metadata:', err)
      setMetadataError('Failed to load metadata')
      setMetadataText(JSON.stringify({}, null, 2))
    } finally {
      setMetadataLoading(false)
    }
  }

  const closeMetadataModal = () => {
    setMetadataModal({ open: false, pdf: null })
    setMetadataText('')
    setMetadataError(null)
  }

  const saveMetadata = async () => {
    if (!metadataModal.pdf) return

    // Validate JSON
    try {
      const parsedMetadata = JSON.parse(metadataText)

      if (typeof parsedMetadata !== 'object' || Array.isArray(parsedMetadata)) {
        setMetadataError('Metadata must be a JSON object')
        return
      }

      setMetadataSaving(true)
      setMetadataError(null)

      const response = await fetch(`${API_URL}/api/pdfs/${metadataModal.pdf.id}/metadata`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: metadataText,
      })

      if (!response.ok) {
        throw new Error('Failed to save metadata')
      }

      const result = await response.json()

      // Success - close modal
      closeMetadataModal()
      setError(null)

    } catch (err) {
      if (err instanceof SyntaxError) {
        setMetadataError('Invalid JSON format')
      } else {
        setMetadataError(err.message || 'Failed to save metadata')
      }
      console.error('Error saving metadata:', err)
    } finally {
      setMetadataSaving(false)
    }
  }

  return (
    <div className="app">
      <header className="header">
        <div className="header-content">
          <div className="header-text">
            <h1>PDF API Test Bed</h1>
            <p>Upload, view, and manage PDFs via the Sourdough API</p>
          </div>
          <a
            href="https://sourdough.dev.sprkzdoc.com/openapi"
            target="_blank"
            rel="noopener noreferrer"
            className="api-docs-link"
          >
            📖 API Documentation
          </a>
        </div>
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
                      onClick={() => openMetadataModal(pdf)}
                      className="btn btn-secondary"
                      title="Edit metadata"
                    >
                      Metadata
                    </button>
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
              <button onClick={() => { setSelectedPdf(null); setPdfUrl(null); setPdfMetadata(null); }} className="close-viewer-btn">
                Close Viewer
              </button>
            </div>
            <div className="viewer-container">
              <PDFViewerWrapper pdfUrl={pdfUrl} pdfMetadata={pdfMetadata} role="patient" />
            </div>
          </section>
        )}
      </div>

      {/* Metadata Modal */}
      {metadataModal.open && (
        <div className="modal-overlay" onClick={closeMetadataModal}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>Edit Metadata</h2>
              <button onClick={closeMetadataModal} className="modal-close-btn">×</button>
            </div>

            <div className="modal-body">
              {metadataModal.pdf && (
                <div className="modal-info">
                  <strong>PDF:</strong> {metadataModal.pdf.filename}
                  <br />
                  <strong>ID:</strong> {metadataModal.pdf.id}
                </div>
              )}

              {metadataError && (
                <div className="metadata-error">
                  {metadataError}
                </div>
              )}

              {metadataLoading ? (
                <div className="metadata-loading">
                  <div className="spinner"></div>
                  <p>Loading metadata...</p>
                </div>
              ) : (
                <>
                  <label htmlFor="metadata-textarea" className="metadata-label">
                    Metadata JSON:
                  </label>
                  <textarea
                    id="metadata-textarea"
                    className="metadata-textarea"
                    value={metadataText}
                    onChange={(e) => setMetadataText(e.target.value)}
                    placeholder='{\n  "title": "Document Title",\n  "author": "Author Name",\n  "tags": ["tag1", "tag2"]\n}'
                    rows={15}
                  />
                  <p className="metadata-hint">
                    Enter valid JSON object. Example: {"{"}"title": "My Document", "author": "John Doe"{"}"}
                  </p>
                </>
              )}
            </div>

            <div className="modal-footer">
              <button
                onClick={closeMetadataModal}
                className="btn btn-secondary"
                disabled={metadataSaving}
              >
                Cancel
              </button>
              <button
                onClick={saveMetadata}
                className="btn btn-primary"
                disabled={metadataLoading || metadataSaving}
              >
                {metadataSaving ? 'Saving...' : 'Save Metadata'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default App
