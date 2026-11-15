export type CompanionMood = 'idle' | 'typing' | 'focus' | 'break' | 'celebrate' | 'petted' | 'walking' | 'held' | 'eating'

export type CatTheme = 'calico' | 'white' | 'orange' | 'black'

export type CatAccessory = 'none' | 'glasses' | 'chef-hat' | 'crown' | 'sleep-cap' | 'scarf'

export interface AccessoryDefinition {
  id: CatAccessory
  name: string
  icon: string
  requiredFish: number
  description: string
}

export interface CompanionStats {
  pets: number
  keystrokes: number
  fishTreats: number
  fishFed: number
  friendshipLevel: number
}

export interface CompanionSettings {
  enabled: boolean
  soundEnabled: boolean
  name: string
  isMinimized: boolean
  isRoaming: boolean
  theme: CatTheme
  position?: { x: number; y: number } | null
  accessory: CatAccessory
  unlockedAccessories: CatAccessory[]
}
