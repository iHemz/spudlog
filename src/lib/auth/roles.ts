/**
 * Who may do what. The database enforces the same rules (RLS: can_write()
 * for drilling data, can_write_costs() for costs, can_write_tubulars() for
 * pipe and tallies); these only decide what
 * the pages offer.
 */
export const ROLES = ["admin", "engineer", "cost", "materials", "viewer"] as const;
export type Role = (typeof ROLES)[number];

/** Wells, plans and daily reports. */
export const canWriteDrilling = (role: Role) => role === "admin" || role === "engineer";

/** AFEs, vendors, contracts and cost lines. */
export const canWriteCosts = (role: Role) => role === "admin" || role === "engineer" || role === "cost";

/** The pipe catalogue, stock, movements, tallies and string needs. */
export const canWriteTubulars = (role: Role) => role === "admin" || role === "engineer" || role === "materials";

export const ROLE_LABELS: Record<Role, { name: string; withArticle: string; does: string }> = {
  admin: { name: "Admin", withArticle: "an admin", does: "everything, and manages the team" },
  engineer: { name: "Engineer", withArticle: "an engineer", does: "files reports, sets up wells, records costs and pipe" },
  cost: { name: "Cost", withArticle: "a cost controller", does: "manages AFEs, contracts and costs; reads drilling data" },
  materials: { name: "Materials", withArticle: "a materials officer", does: "receives and moves pipe, builds tallies; reads drilling data" },
  viewer: { name: "Viewer", withArticle: "a viewer", does: "reads everything" },
};

export const isRole = (value: string): value is Role => (ROLES as readonly string[]).includes(value);
