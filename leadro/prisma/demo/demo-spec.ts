/**
 * DEMO DATA (UI pilot, docs/PLAN-ui.md step 1): one fictional home-services company used to show the screens
 * with realistic content. Every person, address, phone number (555-01xx is reserved for fiction) and amount
 * here is made up. Never load this into a real tenant.
 */

export const DEMO_SLUG = "brightline-demo";
export const DEMO_NAME = "Brightline Home Services (Demo)";
export const DEMO_TIME_ZONE = "America/Chicago";

export interface DemoBranch {
  key: string;
  /** Must match a name in `BRANCH_COORDINATES` (prisma/seed/operations-specs.ts) so the branch gets coordinates. */
  name: string;
  city: string;
  state: string;
  postalCode: string;
  timeZone: string;
  center: [number, number];
  /** Streets used for this branch's customer addresses. */
  streets: string[];
}

export interface DemoState {
  key: string;
  name: string;
  /** Region (between the state and its cities). */
  region: string;
  branches: DemoBranch[];
}

export const DEMO_STATES: DemoState[] = [
  {
    key: "tx",
    name: "Texas",
    region: "Texas Metro",
    branches: [
      { key: "dallas", name: "Dallas Central", city: "Dallas", state: "TX", postalCode: "75201", timeZone: "America/Chicago", center: [32.7791, -96.8003], streets: ["Oak Lawn Ave", "Greenville Ave", "Swiss Ave", "Lemmon Ave", "Mockingbird Ln"] },
      { key: "houston", name: "Houston Downtown", city: "Houston", state: "TX", postalCode: "77002", timeZone: "America/Chicago", center: [29.7604, -95.3698], streets: ["Westheimer Rd", "Montrose Blvd", "Heights Blvd", "Bissonnet St", "Shepherd Dr"] },
      { key: "austin", name: "Austin Downtown", city: "Austin", state: "TX", postalCode: "78701", timeZone: "America/Chicago", center: [30.2672, -97.7431], streets: ["South Lamar Blvd", "Barton Springs Rd", "Guadalupe St", "Burnet Rd"] },
    ],
  },
  {
    key: "fl",
    name: "Florida",
    region: "South & Central Florida",
    branches: [
      { key: "miami", name: "Miami Brickell", city: "Miami", state: "FL", postalCode: "33131", timeZone: "America/New_York", center: [25.7617, -80.1918], streets: ["Brickell Ave", "Coral Way", "SW 8th St", "Biscayne Blvd"] },
      { key: "orlando", name: "Orlando Downtown", city: "Orlando", state: "FL", postalCode: "32801", timeZone: "America/New_York", center: [28.5383, -81.3792], streets: ["Orange Ave", "Colonial Dr", "Mills Ave", "Edgewater Dr"] },
    ],
  },
];

/** Office people with a login. `scope: "ROOT"` = the whole company tree (both states). */
export interface DemoOfficePerson {
  login: string;
  templateKey: string;
  firstName: string;
  lastName: string;
  jobTitle: string;
  scope: "TENANT" | "ROOT";
}

export const DEMO_OFFICE: DemoOfficePerson[] = [
  { login: "owner", templateKey: "OWNER_CEO", firstName: "Daniel", lastName: "Brooks", jobTitle: "Owner", scope: "TENANT" },
  { login: "manager", templateKey: "REGIONAL_MANAGER", firstName: "Rachel", lastName: "Morgan", jobTitle: "Operations Manager", scope: "ROOT" },
  { login: "dispatcher", templateKey: "DISPATCHER", firstName: "Marcus", lastName: "Webb", jobTitle: "Dispatcher", scope: "ROOT" },
  { login: "lead-ops", templateKey: "LEAD_OPERATIONS_MANAGER", firstName: "Priya", lastName: "Shah", jobTitle: "Customer Recovery Lead", scope: "ROOT" },
  // UI wave 2b: the finance desk (two people, so one can approve what the other asked for) and HR.
  { login: "finance", templateKey: "FINANCE_DIRECTOR", firstName: "Nora", lastName: "Lindqvist", jobTitle: "Finance Director", scope: "TENANT" },
  { login: "finance2", templateKey: "FINANCE_DIRECTOR", firstName: "Samuel", lastName: "Okoye", jobTitle: "Finance Controller", scope: "TENANT" },
  { login: "hr", templateKey: "HR_MANAGER", firstName: "Leah", lastName: "Goldberg", jobTitle: "HR Manager", scope: "TENANT" },
];

/** Skill sets technicians are built from (codes from prisma/seed/operations-specs.ts). */
export type DemoTrade = "hvac" | "electrical" | "general";

export interface DemoTechnician {
  login: string;
  firstName: string;
  lastName: string;
  branch: string;
  trade: DemoTrade;
}

export const DEMO_TECHNICIANS: DemoTechnician[] = [
  { login: "tech.james", firstName: "James", lastName: "Carter", branch: "dallas", trade: "hvac" },
  { login: "tech.sofia", firstName: "Sofia", lastName: "Ramirez", branch: "dallas", trade: "general" },
  { login: "tech.noah", firstName: "Noah", lastName: "Bennett", branch: "dallas", trade: "electrical" },
  { login: "tech.olivia", firstName: "Olivia", lastName: "Nguyen", branch: "houston", trade: "hvac" },
  { login: "tech.ethan", firstName: "Ethan", lastName: "Price", branch: "houston", trade: "general" },
  { login: "tech.maya", firstName: "Maya", lastName: "Patel", branch: "houston", trade: "electrical" },
  { login: "tech.lucas", firstName: "Lucas", lastName: "Herrera", branch: "austin", trade: "hvac" },
  { login: "tech.grace", firstName: "Grace", lastName: "Kim", branch: "austin", trade: "general" },
  { login: "tech.diego", firstName: "Diego", lastName: "Alvarez", branch: "miami", trade: "hvac" },
  { login: "tech.hannah", firstName: "Hannah", lastName: "Cohen", branch: "miami", trade: "general" },
  { login: "tech.ryan", firstName: "Ryan", lastName: "Foster", branch: "orlando", trade: "hvac" },
  { login: "tech.amara", firstName: "Amara", lastName: "Okafor", branch: "orlando", trade: "general" },
];

/** Customer names; addresses are generated near the branch. */
export const DEMO_CUSTOMER_NAMES: string[] = [
  "Emily Johnson", "Michael Turner", "Sarah Mitchell", "David Rodriguez", "Laura Chen", "Kevin O'Brien", "Angela Brooks",
  "Robert Hughes", "Jessica Flores", "Thomas Wright", "Megan Sullivan", "Carlos Mendoza", "Rebecca Stone", "Brian Walsh",
  "Natalie Rivera", "Steven Park", "Olga Ivanova", "Marcus Greene", "Linda Castillo", "Patrick Doyle", "Hailey Morgan",
  "Andre Washington", "Yuki Tanaka", "Fatima Hassan", "George Miller", "Isabel Torres", "Jonathan Reed", "Claire Dubois",
  "Victor Santos", "Ruth Abrams", "Sunrise Dental Clinic", "Lakeside Apartments LLC", "Maple Street Bakery", "Harbor View Offices",
  "Peter Novak", "Danielle Price", "Samuel Ortiz", "Grace Holloway", "Tyler Benson", "Monica Alvarez",
];

/** Job titles per job type code (job types are the seeded catalog). */
export const DEMO_JOB_TITLES: Record<string, string[]> = {
  "ac-repair": ["AC not cooling", "AC unit making loud noise", "Thermostat not responding", "AC leaking water indoors"],
  "ac-install": ["New central AC installation", "Replace 15-year-old AC unit"],
  "leak-repair": ["Kitchen sink leak", "Water heater leaking", "Bathroom pipe leak"],
  "appliance-service": ["Dishwasher not draining", "Dryer not heating", "Refrigerator too warm"],
  "seasonal-inspection": ["Seasonal HVAC inspection", "Pre-winter furnace check"],
  "panel-upgrade": ["Electrical panel upgrade to 200A"],
};

/** Which job types each trade takes on (keeps every assignment eligible). */
export const TRADE_JOB_TYPES: Record<DemoTrade, string[]> = {
  hvac: ["ac-repair", "ac-install", "seasonal-inspection"],
  electrical: ["panel-upgrade", "leak-repair", "appliance-service"],
  general: ["ac-repair", "leak-repair", "appliance-service", "seasonal-inspection"],
};

/** Typical quote per job type (USD cents). */
export const JOB_TYPE_PRICE: Record<string, number> = {
  "ac-repair": 28_500,
  "ac-install": 640_000,
  "leak-repair": 22_000,
  "appliance-service": 16_500,
  "seasonal-inspection": 12_900,
  "panel-upgrade": 285_000,
};
