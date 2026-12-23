import {
  Archive, Award, Briefcase, CalendarDays, ChartColumn, ClipboardCheck, Clock, FileText, GraduationCap, LayoutDashboard,
  ListTodo, RefreshCw, Settings, History, TrendingUp, Users, Wallet, HandCoins, type LucideIcon,
} from "lucide-react";
import type { Key } from "./i18n";

export type Group = "main" | "affairs" | "career" | "finance" | "work" | "system";
export interface PageDef { id: string; icon: LucideIcon; group: Group; perm: "hr" | "finance" | "admin" | null; label: Key; locked?: boolean }

export const PAGES: PageDef[] = [
  { id: "dashboard", icon: LayoutDashboard, group: "main", perm: null, label: "nav.dashboard", locked: true },
  { id: "employees", icon: Users, group: "main", perm: "hr", label: "nav.employees" },
  { id: "documents", icon: FileText, group: "affairs", perm: "hr", label: "nav.documents" },
  { id: "assignments", icon: Briefcase, group: "affairs", perm: "hr", label: "nav.assignments" },
  { id: "leaves", icon: CalendarDays, group: "affairs", perm: "hr", label: "nav.leaves" },
  { id: "attendance", icon: Clock, group: "affairs", perm: "hr", label: "nav.attendance" },
  { id: "recognition", icon: Award, group: "affairs", perm: "hr", label: "nav.recognition" },
  { id: "career", icon: TrendingUp, group: "career", perm: "hr", label: "nav.career" },
  { id: "training", icon: GraduationCap, group: "career", perm: "hr", label: "nav.training" },
  { id: "files", icon: ClipboardCheck, group: "career", perm: "hr", label: "nav.files" },
  { id: "payroll", icon: Wallet, group: "finance", perm: "finance", label: "nav.payroll" },
  { id: "advances", icon: HandCoins, group: "finance", perm: "finance", label: "nav.advances" },
  { id: "tasks", icon: ListTodo, group: "work", perm: "hr", label: "nav.tasks" },
  { id: "archive", icon: Archive, group: "work", perm: "hr", label: "nav.archive" },
  { id: "reports", icon: ChartColumn, group: "work", perm: null, label: "nav.reports" },
  { id: "users", icon: History, group: "system", perm: "admin", label: "nav.users" },
  { id: "settings", icon: Settings, group: "system", perm: null, label: "nav.settings", locked: true },
  { id: "updates", icon: RefreshCw, group: "system", perm: null, label: "nav.updates" },
];
export const GROUPS: Group[] = ["main", "affairs", "career", "finance", "work", "system"];
export const pageDef = (id: string) => PAGES.find((p) => p.id === id);

/** Link to a record; official papers live inside their employee's file. */
export const recordHref = (kind: string, id: number, employeeId?: number | null) =>
  kind === "personal_docs" && employeeId ? `#/employees/${employeeId}` : `#/${KIND_PAGE[kind] ?? kind}/${id}`;

/** Which page (and tab) shows a record of a kind; the record's id follows it in the address. */
export const KIND_PAGE: Record<string, string> = {
  employees: "employees", documents: "documents", assignments: "assignments", leaves: "leaves", attendance: "attendance",
  recognition: "recognition", promotions: "career/history", transfers: "career/transfers", training: "training", evaluations: "files/evaluations",
  contracts: "files/contracts", retirements: "files/retirements", assets: "advances/assets", advances: "advances", advance_payments: "advances/payments",
  tasks: "tasks", payroll_items: "payroll/items",
};
