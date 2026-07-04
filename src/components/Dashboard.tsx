import React, { useState, useEffect } from 'react'
import {
  LogOut,
  Plus,
  FileText,
  Trash2,
  Search,
  Upload,
  X,
  File,
  Image as ImageIcon,
  Download,
  FolderOpen,
  Briefcase,
  Paperclip,
  Calendar,
  Loader2
} from 'lucide-react'
import { databases, storage, Query, ID } from '../lib/appwrite'

interface User {
  id: string;
  name: string;
  email: string;
}

interface Attachment {
  id: string;
  name: string;
  size: number;
  type: string;
}

interface Note {
  id: string;
  title: string;
  content: string;
  createdAt: string;
  attachments: Attachment[];
}

interface DashboardProps {
  user: User;
  onLogout: () => void;
}

export default function Dashboard({ user, onLogout }: DashboardProps) {
  const [notes, setNotes] = useState<Note[]>([])
  const [title, setTitle] = useState('')
  const [content, setContent] = useState('')
  const [attachments, setAttachments] = useState<Attachment[]>([])
  const [searchQuery, setSearchQuery] = useState('')
  const [isDragging, setIsDragging] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [isUploading, setIsUploading] = useState(false)
  const [isLoadingNotes, setIsLoadingNotes] = useState(true)

  const databaseId = import.meta.env.VITE_APPWRITE_DATABASE_ID?.trim() || ''
  const collectionId = import.meta.env.VITE_APPWRITE_COLLECTION_NOTES_ID?.trim() || ''
  const bucketId = import.meta.env.VITE_APPWRITE_BUCKET_ID?.trim() || ''

  // Load notes from Appwrite Database
  useEffect(() => {
    const fetchNotes = async () => {
      if (!databaseId || !collectionId || databaseId === 'placeholder') {
        setIsLoadingNotes(false)
        return
      }

      try {
        const res = await databases.listDocuments(
          databaseId,
          collectionId,
          [
            Query.equal('userId', user.id),
            Query.orderDesc('$createdAt')
          ]
        )

        const mappedNotes: Note[] = res.documents.map((doc: any) => {
          const parsedAttachments: Attachment[] = (doc.files || []).map((fileStr: string) => {
            try {
              return JSON.parse(fileStr)
            } catch (err) {
              return { id: fileStr, name: 'Attachment', size: 0, type: 'application/octet-stream' }
            }
          })

          return {
            id: doc.$id,
            title: doc.title,
            content: doc.content,
            createdAt: new Date(doc.$createdAt).toLocaleString(),
            attachments: parsedAttachments
          }
        })

        setNotes(mappedNotes)
      } catch (e: any) {
        console.error('Failed to load notes from Appwrite:', e)
      } finally {
        setIsLoadingNotes(false)
      }
    }

    fetchNotes()
  }, [user.id, databaseId, collectionId])

  // Format bytes
  const formatBytes = (bytes: number, decimals = 2) => {
    if (bytes === 0) return '0 Bytes'
    const k = 1024
    const dm = decimals < 0 ? 0 : decimals
    const sizes = ['Bytes', 'KB', 'MB', 'GB']
    const i = Math.floor(Math.log(bytes) / Math.log(k))
    return parseFloat((bytes / Math.pow(k, i)).toFixed(dm)) + ' ' + sizes[i]
  }

  // Upload files to Appwrite Storage in parallel
  const processFiles = async (files: File[]) => {
    if (!bucketId || bucketId === 'placeholder') {
      alert('Appwrite Bucket ID is not configured. Please fill in your .env file.')
      return
    }

    setIsUploading(true)

    const uploadPromises = files.map(async (file) => {
      // Allow up to 10MB since we are using cloud storage
      if (file.size > 10 * 1024 * 1024) {
        alert(`File "${file.name}" exceeds the 10MB limit. Please upload a smaller file.`)
        return
      }

      try {
        const uploadedFile = await storage.createFile({
          bucketId,
          fileId: ID.unique(),
          file
        })

        const newAttachment: Attachment = {
          id: uploadedFile.$id,
          name: file.name,
          size: file.size,
          type: file.type
        }
        setAttachments((prev) => [...prev, newAttachment])
      } catch (err: any) {
        alert(`Failed to upload "${file.name}": ${err?.message || err}`)
        console.error(err)
      }
    })

    await Promise.all(uploadPromises)
    setIsUploading(false)
  }

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      processFiles(Array.from(e.target.files))
    }
  }

  // Drag and Drop Handlers
  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault()
    setIsDragging(true)
  }

  const handleDragLeave = () => {
    setIsDragging(false)
  }

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault()
    setIsDragging(false)
    if (e.dataTransfer.files) {
      processFiles(Array.from(e.dataTransfer.files))
    }
  }

  // Delete pending attachment from Appwrite Storage
  const removeAttachmentBeforeSave = async (id: string) => {
    if (!bucketId || bucketId === 'placeholder') return

    try {
      await storage.deleteFile({ bucketId, fileId: id })
      setAttachments((prev) => prev.filter((a) => a.id !== id))
    } catch (err) {
      console.error('Failed to delete pending attachment:', err)
      setAttachments((prev) => prev.filter((a) => a.id !== id))
    }
  }

  // Create document in Appwrite Database
  const handleCreateNote = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!title.trim() && !content.trim()) return

    if (!databaseId || !collectionId || databaseId === 'placeholder') {
      alert('Appwrite Database or Collection ID is not configured. Please fill in your .env file.')
      return
    }

    setIsSubmitting(true)

    try {
      const serializedAttachments = attachments.map((att) => JSON.stringify(att))

      const doc = await databases.createDocument(
        databaseId,
        collectionId,
        ID.unique(),
        {
          title: title.trim() || 'Untitled Note',
          content: content.trim(),
          userId: user.id,
          files: serializedAttachments
        }
      )

      const newNote: Note = {
        id: doc.$id,
        title: doc.title,
        content: doc.content,
        createdAt: new Date(doc.$createdAt).toLocaleString(),
        attachments
      }

      setNotes((prev) => [newNote, ...prev])
      setTitle('')
      setContent('')
      setAttachments([])
    } catch (e: any) {
      alert(`Failed to save note: ${e.message}`)
      console.error(e)
    } finally {
      setIsSubmitting(false)
    }
  }

  // Delete document and attached files
  const handleDeleteNote = async (noteId: string) => {
    if (!confirm('Are you sure you want to delete this note and its attachments?')) return

    if (!databaseId || !collectionId || databaseId === 'placeholder') return

    try {
      const noteToDelete = notes.find((n) => n.id === noteId)
      if (noteToDelete && bucketId && bucketId !== 'placeholder') {
        for (const att of noteToDelete.attachments) {
          try {
            await storage.deleteFile({ bucketId, fileId: att.id })
          } catch (err) {
            console.error(`Failed to delete file ${att.id}:`, err)
          }
        }
      }

      await databases.deleteDocument(databaseId, collectionId, noteId)
      setNotes((prev) => prev.filter((n) => n.id !== noteId))
    } catch (e: any) {
      alert(`Failed to delete note: ${e.message}`)
      console.error(e)
    }
  }

  // Search Filter
  const filteredNotes = notes.filter((note) => {
    const query = searchQuery.toLowerCase()
    const matchesTitle = note.title.toLowerCase().includes(query)
    const matchesContent = note.content.toLowerCase().includes(query)
    const matchesFiles = note.attachments.some((att) =>
      att.name.toLowerCase().includes(query)
    )
    return matchesTitle || matchesContent || matchesFiles
  })

  // Quick Stats
  const totalNotes = notes.length
  const totalFiles = notes.reduce((acc, note) => acc + note.attachments.length, 0)
  const totalStorage = notes.reduce(
    (acc, note) => acc + note.attachments.reduce((sum, att) => sum + att.size, 0),
    0
  )

  // Get file type icon
  const getFileIcon = (type: string) => {
    if (type.startsWith('image/')) return <ImageIcon className="w-5 h-5 text-pink-400" />
    if (type.includes('pdf')) return <FileText className="w-5 h-5 text-red-400" />
    return <File className="w-5 h-5 text-blue-400" />
  }

  return (
    <div className="min-h-screen flex flex-col md:flex-row bg-[#07080d]">

      {/* Sidebar Section */}
      <aside className="w-full md:w-64 bg-[#0a0c14] border-b md:border-b-0 md:border-r border-glass-border flex flex-col justify-between shrink-0">
        <div>
          {/* User profile segment */}
          <div className="p-6 border-b border-glass-border flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-brand to-accent flex items-center justify-center font-bold text-white shadow-lg">
              {user.name.charAt(0).toUpperCase()}
            </div>
            <div className="overflow-hidden">
              <h2 className="text-sm font-semibold text-slate-200 truncate">{user.name}</h2>
              <p className="text-xs text-slate-500 truncate">{user.email}</p>
            </div>
          </div>

          {/* Quick stats segment */}
          <div className="p-6 space-y-4">
            <h3 className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Quick Stats</h3>
            <div className="grid grid-cols-1 gap-3">
              <div className="p-3.5 bg-slate-900/40 border border-slate-800/60 rounded-xl flex items-center gap-3">
                <FolderOpen className="w-5 h-5 text-brand" />
                <div>
                  <div className="text-xs text-slate-500">Notes</div>
                  <div className="text-sm font-bold text-slate-200">{totalNotes}</div>
                </div>
              </div>
              <div className="p-3.5 bg-slate-900/40 border border-slate-800/60 rounded-xl flex items-center gap-3">
                <Paperclip className="w-5 h-5 text-accent" />
                <div>
                  <div className="text-xs text-slate-500">Files Attached</div>
                  <div className="text-sm font-bold text-slate-200">{totalFiles}</div>
                </div>
              </div>
              <div className="p-3.5 bg-slate-900/40 border border-slate-800/60 rounded-xl flex items-center gap-3">
                <Briefcase className="w-5 h-5 text-emerald-400" />
                <div>
                  <div className="text-xs text-slate-500">Storage Used</div>
                  <div className="text-sm font-bold text-slate-200">{formatBytes(totalStorage)}</div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Sidebar Footer Logout */}
        <div className="p-6 border-t border-glass-border">
          <button
            onClick={onLogout}
            className="w-full py-2.5 px-4 bg-slate-900/60 border border-slate-800 hover:border-brand/40 hover:bg-brand/5 hover:text-brand text-slate-400 text-sm font-semibold rounded-xl transition-all duration-200 flex items-center justify-center gap-2 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <main className="flex-1 flex flex-col min-w-0">
        {/* Top Header Navigation */}
        <header className="h-16 border-b border-glass-border px-6 flex items-center justify-between gap-4 bg-[#07080d]/60 backdrop-blur-md sticky top-0 z-20">
          <div className="flex items-center gap-2">
            <span className="text-lg font-bold bg-gradient-to-r from-brand to-accent bg-clip-text text-transparent">NoteSpace</span>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-800 text-slate-400 uppercase">Dashboard</span>
          </div>

          {/* Search bar */}
          <div className="relative max-w-md w-full sm:w-64 md:w-80">
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-500">
              <Search className="w-4 h-4" />
            </div>
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search notes or attachments..."
              className="w-full pl-9 pr-4 py-2 bg-slate-900/40 border border-slate-800/80 focus:border-brand/60 focus:ring-1 focus:ring-brand/40 rounded-xl text-xs text-slate-200 placeholder-slate-600 outline-none transition-all"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-500 hover:text-slate-300"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>
        </header>

        {/* Dashboard Panels */}
        <div className="flex-grow p-6 grid grid-cols-1 xl:grid-cols-3 gap-6 overflow-y-auto">

          {/* Note Creator Container (1 Column Wide) */}
          <div className="xl:col-span-1 space-y-6">
            <div className="bg-glass-bg border border-glass-border backdrop-blur-md rounded-2xl p-6 shadow-xl space-y-4 sticky top-22">
              <h2 className="text-base font-bold text-slate-200 flex items-center gap-2">
                <Plus className="w-5 h-5 text-brand" />
                <span>Create New Note</span>
              </h2>

              <form onSubmit={handleCreateNote} className="space-y-4">
                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Note Title</label>
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="E.g., Shopping List, Meeting Docs"
                    className="w-full px-3.5 py-2.5 bg-slate-950/80 border border-slate-800 focus:border-brand focus:ring-1 focus:ring-brand rounded-xl text-sm text-slate-200 placeholder-slate-700 outline-none transition-all duration-200"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Note Content</label>
                  <textarea
                    rows={4}
                    value={content}
                    onChange={(e) => setContent(e.target.value)}
                    placeholder="Write details, outlines, or ideas here..."
                    className="w-full px-3.5 py-2.5 bg-slate-950/80 border border-slate-800 focus:border-brand focus:ring-1 focus:ring-brand rounded-xl text-sm text-slate-200 placeholder-slate-700 outline-none transition-all duration-200 resize-none"
                  />
                </div>

                {/* File Upload Drop Zone */}
                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Upload Files</label>
                  <div
                    onDragOver={handleDragOver}
                    onDragLeave={handleDragLeave}
                    onDrop={handleDrop}
                    className={`border-2 border-dashed rounded-xl p-4 text-center cursor-pointer transition-all duration-200 relative ${isDragging
                      ? 'border-brand bg-brand/5 scale-[1.01]'
                      : 'border-slate-800 hover:border-slate-700 bg-slate-950/40 hover:bg-slate-950/60'
                      }`}
                  >
                    <input
                      type="file"
                      multiple
                      onChange={handleFileChange}
                      className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                    />
                    <Upload className={`w-6 h-6 mx-auto mb-2 transition-colors ${isDragging ? 'text-brand' : 'text-slate-500'}`} />
                    <span className="block text-xs font-semibold text-slate-400">Drag & drop files or click to browse</span>
                    <span className="block text-[10px] text-slate-600 mt-1">Images or PDFs, Max 10MB</span>
                  </div>
                </div>

                {/* Pending attachments listing */}
                {(attachments.length > 0 || isUploading) && (
                  <div className="space-y-2">
                    <div className="text-[10px] font-bold text-slate-500 uppercase tracking-wider flex justify-between">
                      <span>Attachments ({attachments.length})</span>
                      <span>Total: {formatBytes(attachments.reduce((s, a) => s + a.size, 0))}</span>
                    </div>
                    <div className="max-h-32 overflow-y-auto space-y-1.5 pr-1">
                      {attachments.map((att) => (
                        <div
                          key={att.id}
                          className="flex items-center justify-between p-2 bg-slate-900/60 border border-slate-850 rounded-lg text-xs"
                        >
                          <div className="flex items-center gap-2 overflow-hidden mr-2">
                            {getFileIcon(att.type)}
                            <span className="text-slate-300 font-medium truncate" title={att.name}>
                              {att.name}
                            </span>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <span className="text-[10px] text-slate-500">{formatBytes(att.size)}</span>
                            <button
                              type="button"
                              onClick={() => removeAttachmentBeforeSave(att.id)}
                              className="text-slate-500 hover:text-red-400 p-0.5 rounded transition-colors"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                      {isUploading && (
                        <div className="flex items-center justify-center p-3 bg-slate-900/40 rounded-lg gap-2 text-slate-500 text-xs border border-dashed border-slate-800">
                          <Loader2 className="w-3.5 h-3.5 animate-spin text-brand" />
                          <span>Uploading file(s)...</span>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* Save Note Button */}
                <button
                  type="submit"
                  disabled={isSubmitting || isUploading || (!title.trim() && !content.trim())}
                  className="w-full py-2.5 px-4 bg-brand hover:bg-brand/90 disabled:bg-slate-800 disabled:text-slate-500 disabled:cursor-not-allowed text-white font-semibold text-sm rounded-xl shadow-lg shadow-brand-glow transition-all duration-200 flex items-center justify-center gap-2 cursor-pointer"
                >
                  {isSubmitting ? (
                    <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
                  ) : (
                    <>
                      <Plus className="w-4 h-4" />
                      <span>Save Note</span>
                    </>
                  )}
                </button>
              </form>
            </div>
          </div>

          {/* Notes Grid Display (2 Columns Wide) */}
          <div className="xl:col-span-2 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-300 flex items-center gap-2">
                <FolderOpen className="w-5 h-5 text-accent" />
                <span>My Notes ({filteredNotes.length})</span>
              </h2>
              {searchQuery && (
                <span className="text-xs text-slate-500 bg-slate-900 border border-slate-800 px-3 py-1 rounded-full">
                  Filtered by: "{searchQuery}"
                </span>
              )}
            </div>

            {isLoadingNotes ? (
              <div className="h-64 flex flex-col items-center justify-center border border-slate-800/60 bg-slate-950/10 rounded-2xl p-8 text-center gap-3">
                <Loader2 className="w-8 h-8 text-brand animate-spin" />
                <span className="text-xs text-slate-500 uppercase tracking-wider font-semibold">Fetching notes from Appwrite...</span>
              </div>
            ) : filteredNotes.length === 0 ? (
              <div className="h-64 flex flex-col items-center justify-center border border-slate-800/60 bg-slate-950/10 rounded-2xl p-8 text-center">
                <FileText className="w-12 h-12 text-slate-700 mb-4 animate-bounce" />
                <h3 className="text-sm font-semibold text-slate-400">No notes found</h3>
                <p className="text-xs text-slate-600 mt-1 max-w-sm">
                  {searchQuery
                    ? 'Adjust your search query to find other saved notes.'
                    : 'Create your first note on the left panel to begin archiving documents.'}
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {filteredNotes.map((note) => (
                  <div
                    key={note.id}
                    className="bg-glass-bg border border-glass-border hover:border-slate-700 rounded-2xl p-5 shadow-lg flex flex-col justify-between hover:scale-[1.01] hover:shadow-2xl transition-all duration-200 group"
                  >
                    <div>
                      {/* Note Header */}
                      <div className="flex justify-between items-start gap-4 mb-3">
                        <h3 className="text-sm font-bold text-slate-200 group-hover:text-brand transition-colors line-clamp-1">
                          {note.title}
                        </h3>
                        <button
                          onClick={() => handleDeleteNote(note.id)}
                          className="text-slate-500 hover:text-red-400 hover:bg-red-500/10 p-1.5 rounded-lg transition-all cursor-pointer opacity-0 group-hover:opacity-100 focus:opacity-100"
                          title="Delete note"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>

                      {/* Created date/time */}
                      <div className="flex items-center gap-1.5 text-[10px] text-slate-500 mb-3">
                        <Calendar className="w-3.5 h-3.5" />
                        <span>{note.createdAt}</span>
                      </div>

                      {/* Content block */}
                      {note.content && (
                        <p className="text-xs text-slate-400 whitespace-pre-wrap line-clamp-4 leading-relaxed mb-4">
                          {note.content}
                        </p>
                      )}
                    </div>

                    {/* Note File Attachments */}
                    {note.attachments.length > 0 && bucketId && bucketId !== 'placeholder' && (
                      <div className="border-t border-glass-border/60 pt-4 mt-auto space-y-2">
                        <div className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                          Attachments ({note.attachments.length})
                        </div>
                        <div className="space-y-1.5 max-h-40 overflow-y-auto">
                          {note.attachments.map((att) => {
                            const isImage = att.type.startsWith('image/')
                            const downloadUrl = storage.getFileDownload({ bucketId, fileId: att.id }).toString()
                            const previewUrl = storage.getFileView({ bucketId, fileId: att.id }).toString()

                            return (
                              <div
                                key={att.id}
                                className="flex flex-col bg-slate-950/60 border border-slate-900 hover:border-slate-800 rounded-xl p-2.5 transition-all"
                              >
                                <div className="flex items-center justify-between text-xs overflow-hidden">
                                  <div className="flex items-center gap-2 overflow-hidden pr-2">
                                    {getFileIcon(att.type)}
                                    <span className="text-slate-300 font-semibold truncate" title={att.name}>
                                      {att.name}
                                    </span>
                                  </div>
                                  <a
                                    href={downloadUrl}
                                    download={att.name}
                                    className="p-1 text-slate-400 hover:text-brand hover:bg-brand/10 rounded transition-all cursor-pointer shrink-0"
                                    title="Download File"
                                  >
                                    <Download className="w-3.5 h-3.5" />
                                  </a>
                                </div>

                                {/* Thumbnail preview for image files */}
                                {isImage && (
                                  <div className="mt-2.5 rounded-lg overflow-hidden border border-slate-900 h-24 bg-slate-950 flex items-center justify-center relative group/preview">
                                    <img
                                      src={previewUrl}
                                      alt={att.name}
                                      className="object-contain max-h-full max-w-full opacity-90 hover:opacity-100 transition-opacity"
                                      loading="lazy"
                                    />
                                  </div>
                                )}
                              </div>
                            )
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

        </div>
      </main>
    </div>
  )
}
