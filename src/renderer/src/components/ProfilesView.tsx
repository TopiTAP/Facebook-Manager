import { useEffect, useState } from 'react'
import type { FacebookProfile } from '../../../shared/types'

export interface WorkspaceProps {
  onProfileChanged: () => Promise<void>
  showToast: (message: string, type?: 'error' | 'success' | 'info') => void
}
export function ProfilesView({
  onProfileChanged,
  showToast,
  onNavigateToPages
}: WorkspaceProps & { onNavigateToPages: () => void }): React.JSX.Element {
  const [profiles, setProfiles] = useState<FacebookProfile[]>([])
  const [current, setCurrent] = useState<string>()
  const [connected, setConnected] = useState<string[]>([])
  const [name, setName] = useState('')
  const [edit, setEdit] = useState('')
  const [busy, setBusy] = useState(false)
  const reload = async (): Promise<void> => {
    const [list, active, ids] = await Promise.all([
      window.api.getProfiles(),
      window.api.getActiveProfile(),
      window.api.connectedPages()
    ])
    setProfiles(list)
    setCurrent(active?.id)
    setConnected(ids)
  }
  useEffect(() => {
    void Promise.resolve().then(reload).catch(console.error)
  }, [])
  const run = async (action: () => Promise<unknown>): Promise<void> => {
    if (busy) return
    setBusy(true)
    try {
      await action()
      await reload()
      await onProfileChanged()
    } catch (e) {
      showToast(String(e), 'error')
    } finally {
      setBusy(false)
    }
  }
  const secondary = 'theme-btn-secondary rounded-lg px-3 py-2 text-xs'
  const primary = 'titanium-btn-primary text-white rounded-lg px-4 py-2 text-xs'
  return (
    <div className="space-y-4 text-sm">
      <section className="theme-card p-5 rounded-2xl space-y-3">
        <h2 className="text-lg font-bold">Local Profiles</h2>
        <p className="text-slate-400">
          Group Pages by workspace. Publishing requires an authorized Page access token. The app
          retains it in memory until you disconnect or quit. Never enter a Facebook password here.
        </p>
        <form
          className="flex flex-wrap gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            if (!name.trim()) return
            void run(async () => {
              if (edit) await window.api.updateProfile(edit, { name: name.trim() })
              else await window.api.createProfile(name.trim())
              setName('')
              setEdit('')
            })
          }}
        >
          <input
            aria-label="Profile name"
            placeholder="Profile name"
            required
            maxLength={90}
            className="rounded-lg bg-slate-800 text-white p-2"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <button className={primary} disabled={busy}>
            {edit ? 'Save name' : 'Add profile'}
          </button>
          {edit && (
            <button
              type="button"
              className={secondary}
              onClick={() => {
                setEdit('')
                setName('')
              }}
            >
              Cancel
            </button>
          )}
          <button type="button" className={secondary} onClick={onNavigateToPages}>
            Facebook Pages
          </button>
          <button
            type="button"
            className={secondary}
            onClick={() =>
              void run(() => window.api.openExternalUrl('https://business.facebook.com/'))
            }
          >
            Open Business Suite
          </button>
        </form>
      </section>
      {profiles.map((p) => (
        <section key={p.id} className="theme-card p-5 rounded-2xl space-y-3">
          <div className="flex items-center gap-3 flex-wrap">
            <h3 className="font-bold mr-auto">
              {p.name} · {p.pages.length} Pages
            </h3>
            {current === p.id ? (
              <span className="text-emerald-400">Active profile</span>
            ) : (
              <button
                disabled={busy}
                className={secondary}
                onClick={() => void run(() => window.api.setActiveProfile(p.id))}
              >
                Use profile
              </button>
            )}
            <button
              className={secondary}
              onClick={() => {
                setEdit(p.id)
                setName(p.name)
              }}
            >
              Rename
            </button>
            <button
              disabled={busy || profiles.length < 2}
              className={secondary}
              onClick={() => {
                if (
                  window.confirm(
                    'Remove this local profile and its Page entries? Facebook is unaffected.'
                  )
                )
                  void run(() => window.api.deleteProfile(p.id))
              }}
            >
              Remove
            </button>
          </div>
          {p.pages.map((page) => {
            const id = page.pageId || ''
            return (
              <form
                key={page.id}
                className="flex flex-wrap gap-3 items-center border-t border-slate-700 pt-3"
                onSubmit={(e) => {
                  e.preventDefault()
                  const form = e.currentTarget
                  const token = String(new FormData(form).get('token') || '')
                  form.reset()
                  void run(async () => {
                    const label = await window.api.connectPage(id, token)
                    showToast('Authorized ' + label, 'success')
                  })
                }}
              >
                <span className="mr-auto">
                  {page.name} · {id}
                </span>
                {connected.includes(id) ? (
                  <button
                    type="button"
                    disabled={busy}
                    className={secondary}
                    onClick={() => void run(() => window.api.disconnectPage(id))}
                  >
                    Disconnect Page
                  </button>
                ) : (
                  <>
                    <input
                      className="rounded-lg bg-slate-800 text-white p-2"
                      type="password"
                      autoComplete="off"
                      placeholder="Page access token"
                      aria-label={'Page token for ' + page.name}
                      name="token"
                      required
                    />
                    <button className={primary} disabled={busy || !id}>
                      Connect Page
                    </button>
                  </>
                )}
              </form>
            )
          })}
        </section>
      ))}
    </div>
  )
}
