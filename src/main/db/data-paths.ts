import { app } from 'electron'
import * as path from 'path'
import * as fs from 'fs'

export class DataPathManager {
  private static cachedDataRoot: string | null = null

  /**
   * Per-user workspace, separate from unpacked builds and legacy profile storage.
   */
  public static workspacePath(): string {
    return path.join(app.getPath('userData'), app.isPackaged ? 'Workspace' : 'Development', 'Data')
  }

  public static getDataRoot(): string {
    if (this.cachedDataRoot) return this.cachedDataRoot
    const root = this.workspacePath()
    fs.mkdirSync(root, { recursive: true, mode: 0o700 })
    this.cachedDataRoot = root
    return root
  }
  /**
   * Path to the main application store file: Data/store.json
   */
  public static getStoreFilePath(): string {
    return path.join(this.getDataRoot(), 'store.json')
  }

  /** Local profile directories. */
  public static getProfilesDir(): string {
    const dir = path.join(this.getDataRoot(), 'Profiles')
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true })
    return dir
  }

  /**
   * Path for the selected workspace profile.
   */
  public static getProfileDir(profileId: string): string {
    const safeId = profileId.replace(/[^a-zA-Z0-9_-]/g, '_')
    const dir = path.join(this.getProfilesDir(), safeId)
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true })
    return dir
  }
  /**
   * Directory for CSV bulk campaigns: Data/Campaigns
   */
  public static getCampaignsDir(): string {
    const dir = path.join(this.getDataRoot(), 'Campaigns')
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true })
    return dir
  }
}
