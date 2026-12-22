/**
 * The tag names of the elements that are a menu (S46-l): `glass-menu`, and `glass-quick-actions`, `glass-context-menu` and
 * `glass-edit-menu`, which extend it. The items, sections and the menu itself look for their owner with
 * `closest(MENU_OWNER_SELECTOR)`, so a subclass of the menu is the owner of its items too. A new menu subclass adds its tag
 * name here (a selector for a tag that is not defined yet is harmless).
 */
export const MENU_OWNER_SELECTOR = 'glass-menu, glass-quick-actions, glass-context-menu, glass-edit-menu';
