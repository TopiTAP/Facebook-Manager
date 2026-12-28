import React from 'react'
import { X, FileVideo, Send, Edit3, FileText, Clock } from 'lucide-react'
import { ReelPost } from '../../../shared/types'
import { ModalFrame } from './ModalFrame'

interface VideoPreviewModalProps {
  isOpen: boolean
  onClose: () => void
  post: ReelPost | null
  onPublishNow?: (post: ReelPost) => void
  onEditPost?: (post: ReelPost) => void
}

export const VideoPreviewModal: React.FC<VideoPreviewModalProps> = ({
  isOpen,
  onClose,
  post,
  onPublishNow,
  onEditPost
}) => {
  const [failedPath, setFailedPath] = React.useState<string>()
  if (!isOpen || !post) return null

  // Stream via registered media-stream protocol using query param to avoid Chromium host normalization
  const videoSrc = post.videoPath
    ? `media-stream://file?path=${encodeURIComponent(post.videoPath)}`
    : ''

  return (
    <ModalFrame
      label="Video preview"
      onCancel={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-in fade-in"
    >
      <div
        className="bg-slate-900 border border-slate-800 rounded-3xl shadow-2xl w-full max-w-3xl overflow-hidden flex flex-col max-h-[92vh] animate-in zoom-in-95"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800 bg-slate-950/50">
          <div className="flex items-center space-x-3 truncate">
            <div className="w-9 h-9 rounded-xl bg-blue-500/15 border border-blue-500/30 flex items-center justify-center text-blue-400 shrink-0">
              <FileVideo className="w-5 h-5" />
            </div>
            <div className="truncate">
              <h3 className="text-sm font-bold text-white truncate">{post.fileName}</h3>
              <p className="text-xs text-slate-400 flex items-center space-x-2">
                <span>Target: {post.targetPageName || 'General Page'}</span>
                <span>•</span>
                <span>{(post.fileSize / (1024 * 1024)).toFixed(2)} MB</span>
              </p>
            </div>
          </div>
          <button
            aria-label="Close video preview"
            onClick={onClose}
            className="w-8 h-8 rounded-xl bg-slate-800/80 hover:bg-slate-700 text-slate-400 hover:text-white flex items-center justify-center transition-all cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Video Player & Inspector Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {/* Player Container */}
          <div className="relative rounded-2xl overflow-hidden bg-black border border-slate-800 aspect-video flex items-center justify-center shadow-inner">
            {videoSrc ? (
              <video
                src={videoSrc}
                controls
                autoPlay
                onError={() => setFailedPath(videoSrc)}
                onLoadedMetadata={() => setFailedPath(undefined)}
                className="w-full h-full object-contain"
              >
                Your browser does not support the video tag.
              </video>
            ) : (
              <div className="flex flex-col items-center justify-center text-slate-500 p-8 space-y-2">
                <FileVideo className="w-12 h-12 stroke-[1.5]" />
                <p className="text-sm">Video file not found or inaccessible on disk</p>
              </div>
            )}
          </div>

          {failedPath === videoSrc && (
            <p role="alert" className="text-amber-400">
              Preview unavailable. Check the file location and video codec.
            </p>
          )}
          {/* Details & Metadata Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            {/* Left Box: Caption & Hashtags */}
            <div className="bg-slate-950/50 border border-slate-800/80 rounded-2xl p-4 space-y-2">
              <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider flex items-center space-x-1.5">
                <FileText className="w-3.5 h-3.5 text-blue-400" />
                <span>Caption &amp; Text</span>
              </span>
              <p className="text-slate-200 whitespace-pre-wrap leading-relaxed max-h-32 overflow-y-auto pr-1">
                {post.caption || '<No Caption Specified>'}
              </p>
              {post.hashtags && post.hashtags.length > 0 && (
                <div className="flex flex-wrap gap-1 pt-1">
                  {post.hashtags.map((tag, idx) => (
                    <span
                      key={idx}
                      className="px-2 py-0.5 rounded-md bg-blue-500/10 text-blue-300 font-mono text-[10px]"
                    >
                      {tag.startsWith('#') ? tag : `#${tag}`}
                    </span>
                  ))}
                </div>
              )}
            </div>

            {/* Right Box: Scheduling & Config Info */}
            <div className="bg-slate-950/50 border border-slate-800/80 rounded-2xl p-4 space-y-2.5">
              <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider flex items-center space-x-1.5">
                <Clock className="w-3.5 h-3.5 text-emerald-400" />
                <span>Publishing Schedule</span>
              </span>

              <div className="space-y-1.5 text-slate-300">
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">Mode:</span>
                  <span className="font-semibold text-white uppercase">
                    {post.publishMode || 'NOW'}
                  </span>
                </div>
                {post.publishMode === 'schedule' && (
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400">Scheduled Time:</span>
                    <span className="font-semibold text-white">
                      {new Date(post.scheduledTime || post.scheduledDate || '').toLocaleString()}
                    </span>
                  </div>
                )}
                {post.scheduledTimeSlot && (
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400">Peak Window:</span>
                    <span className="font-semibold text-purple-300">{post.scheduledTimeSlot}</span>
                  </div>
                )}
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">Instagram Cross-post:</span>
                  <span
                    className={post.crossPostToInstagram ? 'text-emerald-400' : 'text-slate-500'}
                  >
                    {post.crossPostToInstagram ? 'Enabled' : 'Disabled'}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">Target Page:</span>
                  <span className="font-semibold text-white truncate">
                    {post.targetPageName || 'Page'} · {post.targetPageId}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Modal Footer Actions */}
        <div className="flex items-center justify-between px-6 py-4 border-t border-slate-800 bg-slate-950/50">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold transition-all cursor-pointer"
          >
            Close Preview
          </button>

          <div className="flex items-center space-x-2.5">
            {onEditPost && ['idle', 'failed'].includes(post.status) && (
              <button
                type="button"
                onClick={() => {
                  onClose()
                  onEditPost(post)
                }}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold transition-all cursor-pointer flex items-center space-x-1.5"
              >
                <Edit3 className="w-3.5 h-3.5 text-slate-400" />
                <span>Edit Post</span>
              </button>
            )}

            {onPublishNow && post.status === 'idle' && post.publishMode !== 'draft' && (
              <button
                type="button"
                onClick={() => {
                  onClose()
                  onPublishNow(post)
                }}
                className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold shadow-md transition-all cursor-pointer flex items-center space-x-1.5"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Authorize in saved mode</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </ModalFrame>
  )
}
