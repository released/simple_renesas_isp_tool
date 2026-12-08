// Task children retain one shared chapter order across MCU families.
import {readFile} from 'node:fs/promises';
export const taskCatalog=JSON.parse(await readFile(new URL('./guide_task_pages.json',import.meta.url),'utf8'));
export function primaryPages(pages){return Object.fromEntries(Object.entries(pages).filter(([,item])=>!item.parent));}
