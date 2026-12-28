import { useState } from 'react'
import type { FacebookProfile, PageCategory } from '../../../shared/types'
import type { WorkspaceProps } from './ProfilesView'

export function PageSetupView({
  profiles,
  activeId,
  onProfileChanged,
  onNavigateToDirectory,
  showToast
}: WorkspaceProps & {
  profiles: FacebookProfile[]
  activeId?: string
  onNavigateToDirectory: () => void
}): React.JSX.Element {
  const [busy, setBusy] = useState(false)
  const [profile, setProfile] = useState('')
  const [name, setName] = useState('')
  const [address, setAddress] = useState('')
  const [category, setCategory] = useState<PageCategory>('Reels')
  const save = async (): Promise<void> => {
    const id = profile || activeId
    if (!id || busy) return
    setBusy(true)
    try {
      const metaUrl = /^\d+$/.test(address.trim())
        ? 'https://business.facebook.com/latest/home?asset_id=' + address.trim()
        : address.trim()
      const result = await window.api.validatePageUrl(metaUrl)
      if (!result.valid) throw new Error(result.message)
      await window.api.addPage(id, { name: name.trim(), metaUrl, category })
      setName('')
      setAddress('')
      setProfile('')
      await onProfileChanged()
      showToast('Page added to this workspace.', 'success')
      onNavigateToDirectory()
    } catch (e) {
      showToast(String(e), 'error')
    } finally {
      setBusy(false)
    }
  }
  const input = 'rounded-lg bg-slate-800 p-3 text-white w-full mt-1'
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        void save()
      }}
      className="theme-card max-w-3xl rounded-2xl p-6 grid gap-5 text-sm"
    >
      <h2 className="font-bold text-lg">Add Facebook Page</h2>
      <p>
        Register a Page you manage. Use your normal browser for Facebook sign-in and Page creation.
        Connect publishing separately under Local Profiles.
      </p>
      <label>
        Profile
        <select
          className={input}
          required
          value={profile || activeId || ''}
          onChange={(e) => setProfile(e.target.value)}
        >
          {profiles.map((p) => (
            <option value={p.id} key={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </label>
      <label>
        Page name
        <input
          className={input}
          required
          value={name}
          maxLength={120}
          onChange={(e) => setName(e.target.value)}
        />
      </label>
      <label>
        Numeric Page ID or Business Suite URL
        <input
          className={input}
          value={address}
          required
          onChange={(e) => setAddress(e.target.value)}
          placeholder="https://business.facebook.com/latest/home?asset_id=…"
        />
      </label>
      <label>
        Studio category
        <select
          className={input}
          value={category}
          onChange={(e) => setCategory(e.target.value as PageCategory)}
        >
          {['Reels', 'Videos', 'Images'].map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
      </label>
      <div className="flex flex-wrap gap-3">
        <button
          disabled={busy || !name.trim()}
          className="titanium-btn-primary rounded-lg px-5 py-2 text-white"
        >
          Add Page
        </button>
        <button
          type="button"
          className="theme-btn-secondary rounded-lg px-4 py-2"
          onClick={() =>
            void window.api
              .openExternalUrl('https://www.facebook.com/pages/create/')
              .catch((e) => showToast(String(e), 'error'))
          }
        >
          Create on Facebook
        </button>
      </div>
    </form>
  )
}
