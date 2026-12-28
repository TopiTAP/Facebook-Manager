export class SpintaxService {
  /**
   * Recursively parses and spins a Spintax string
   * e.g. "{OMG|Insane|Unbelievable} watch until the {end|very end} 😱! #viral #reels"
   */
  public static spin(template: string): string {
    if (!template || typeof template !== 'string') return ''

    const spintaxRegex = /\{([^{}]+)\}/

    let match: RegExpExecArray | null = null
    let result = template

    while ((match = spintaxRegex.exec(result)) !== null) {
      const choices = match[1].split('|')
      const randomChoice = choices[Math.floor(Math.random() * choices.length)]
      result =
        result.slice(0, match.index) + randomChoice + result.slice(match.index + match[0].length)
    }

    return result.trim()
  }

  /**
   * Generates N unique spun variations from a single template
   */
  public static generateBatch(template: string, count: number): string[] {
    const results: string[] = []
    const seen = new Set<string>()

    for (let i = 0; i < count; i++) {
      let spun = this.spin(template)
      let attempts = 0
      while (seen.has(spun) && attempts < 10) {
        spun = this.spin(template)
        attempts++
      }
      seen.add(spun)
      results.push(spun)
    }

    return results
  }

  /**
   * Built-in Viral Spintax Templates
   */
  public static getDefaultTemplates(): { name: string; template: string }[] {
    return [
      {
        name: '🔥 High-Energy Viral Hook',
        template:
          "{OMG|Insane|Unbelievable|You won't believe this|Wait for it} 😱! {Watch till the end|Don't miss the ending|Look closely at what happens} 👇\n\n#reels #viral #trending #fb #fbreels"
      },
      {
        name: '💡 Curiosity & Story',
        template:
          '{Did you know this?|Most people have never seen this|This changed everything} 🤯 {Share your thoughts in the comments|Tag a friend who needs to see this|What do you think?} 👇\n\n#reels #viralvideo #facts #trending #explore'
      },
      {
        name: '😂 Entertainment & Humor',
        template:
          "{I can't stop laughing|This is so relatable|Tell me this isn't true} 😂🤣 {Send this to your best friend|Comment your reaction below} 👇\n\n#funny #humor #comedy #reels #viral"
      },
      {
        name: '⚡ Quick Clean Follower Hook',
        template:
          '{Double tap if you agree|Drop a ❤️ if this resonated with you} ✨ {Follow for Part 2|Follow for daily content} 👇\n\n#reels #growth #motivation #trending'
      }
    ]
  }
}
