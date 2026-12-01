export interface Row { name: string; today: number; proposed: number; lcToday: boolean; lcProp: boolean; olToday: boolean; olProp: boolean }
export interface Table { label: string; rows: Row[]; giniToday: number; giniProp: number; healthToday: string; healthProp: string }
export interface Extra { tables: Table[]; facts: Record<string, number> }
