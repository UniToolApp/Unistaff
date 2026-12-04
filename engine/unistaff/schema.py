"""Record kinds: one definition drives the SQL table, validation, search and the UI forms.

Every kind is a real SQLite table with typed columns.  The UI receives the same
definitions through ``meta.schema`` and builds its tables and forms from them; labels
live in the UI dictionaries (``f.<field>`` and ``o.<option>``).
"""
from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any

# --------------------------------------------------------------------------- options
DEGREES = ["primary", "intermediate", "secondary", "diploma", "bachelor", "higher_diploma", "master", "phd"]
EMP_STATUS = ["active", "retired", "transferred", "seconded", "suspended", "resigned", "deceased"]
EMP_TYPES = ["permanent", "contract", "daily"]
SHIFTS = ["morning", "evening", "both"]
GENDERS = ["male", "female"]
MARITAL = ["single", "married", "divorced", "widowed"]

DOC_DIRECTIONS = ["incoming", "outgoing", "internal"]
DOC_TYPES = [
    "appointment", "start", "release", "assignment", "thanks", "appreciation", "deterrence",
    "notice", "warning", "transfer", "secondment", "promotion", "bonus", "confirmation",
    "continuation", "salary_cut", "leave", "mission", "investigation", "retirement", "contract", "other",
]
DOC_STATUS = ["complete", "incomplete"]

ASSIGN_ROLES = ["division_head", "unit_head", "rapporteur", "lab_head", "committee", "other_role"]
LEAVE_TYPES = ["ordinary", "hourly", "sick", "unpaid", "special", "study", "maternity"]
LEAVE_STATUS = ["pending", "approved", "rejected"]
ATT_KINDS = ["absence", "late", "interruption", "start_work", "release_work"]
REC_KINDS = ["thanks", "appreciation", "praise", "notice", "warning", "penalty", "investigation"]
PROMO_KINDS = ["bonus", "promotion"]
TRANSFER_KINDS = ["transfer", "secondment"]
TRAIN_KINDS = ["course", "workshop", "conference", "mission"]
EVAL_GRADES = ["excellent", "very_good", "good", "fair", "weak"]
RETIRE_STATUS = ["preparing", "sent", "completed"]
TASK_PRIORITY = ["low", "medium", "high", "urgent"]
TASK_STATUS = ["open", "in_progress", "done", "cancelled"]
ITEM_TYPES = ["allowance", "reward", "deduction", "salary_cut"]
ITEM_SHIFT = ["morning", "evening", "both"]
FINE_TYPES = ["none", "fixed", "percent"]
PAPER_TYPES = ["appointment_order", "start_order", "national_card", "civil_id", "nationality_cert", "residence_card", "ration_card",
               "passport", "degree_cert", "marriage_contract", "birth_cert", "medical_report", "cv", "other_paper"]


@dataclass(frozen=True)
class F:
    key: str
    type: str = "text"  # text longtext int money percent date month select combo employee document bool
    # combo: free text; ``options`` are built-in values (translated in the UI), the rest come from saved lists
    required: bool = False
    options: tuple[str, ...] = ()
    default: Any = None
    show_if: tuple[str, tuple[str, ...]] | None = None  # (field, values) -> visible only then
    wide: bool = False

    def to_json(self) -> dict:
        d: dict[str, Any] = {"key": self.key, "type": self.type}
        if self.required:
            d["required"] = True
        if self.options:
            d["options"] = list(self.options)
        if self.default is not None:
            d["default"] = self.default
        if self.show_if:
            d["showIf"] = {"field": self.show_if[0], "values": list(self.show_if[1])}
        if self.wide:
            d["wide"] = True
        return d


@dataclass(frozen=True)
class Kind:
    name: str
    group: str  # permission group: hr | finance
    fields: tuple[F, ...]
    title: str  # field shown as the record's name
    date: str | None = None  # main date (timeline, sorting, filters)
    columns: tuple[str, ...] = ()  # default list columns
    employee: bool = True  # linked to an employee
    search: tuple[str, ...] = ()
    filters: tuple[str, ...] = ()  # select fields offered as filters
    extra_sql: tuple[str, ...] = field(default_factory=tuple)

    def field(self, key: str) -> F | None:
        return next((f for f in self.fields if f.key == key), None)

    def to_json(self) -> dict:
        return {
            "name": self.name,
            "group": self.group,
            "title": self.title,
            "date": self.date,
            "employee": self.employee,
            "columns": list(self.columns),
            "filters": list(self.filters),
            "fields": [f.to_json() for f in self.fields],
        }


def o(*v: str) -> tuple[str, ...]:
    return tuple(v)


EMP = F("employee_id", "employee", required=True)
DOC = F("doc_id", "document")
NOTES = F("notes", "longtext", wide=True)

KINDS: dict[str, Kind] = {}


def _k(kind: Kind) -> None:
    KINDS[kind.name] = kind


_k(Kind(
    "employees", "hr", employee=False, title="full_name", date="hire_date",
    fields=(
        F("emp_no", "text"), F("full_name", required=True), F("mother_name"), F("gender", "select", options=o(*GENDERS)),
        F("birth_date", "date"), F("birth_place"), F("national_id"), F("marital_status", "select", options=o(*MARITAL)),
        F("children_count", "int", default=0), F("phone"), F("email"), F("address", wide=True),
        F("degree", "select", options=o(*DEGREES), required=True), F("specialization"), F("university"), F("graduation_year", "int"),
        F("job_title", required=True), F("grade", "int"), F("stage", "int"),
        F("hire_date", "date"), F("start_date", "date"),
        F("department"), F("division"), F("unit"),
        F("employment_type", "select", options=o(*EMP_TYPES), default="permanent"),
        F("status", "select", options=o(*EMP_STATUS), default="active"),
        F("shift", "select", options=o(*SHIFTS), default="morning", show_if=("degree", ("bachelor",))),
        F("nominal_salary", "money"),
        F("evening_salary", "money", show_if=("shift", ("evening", "both"))),
        F("last_bonus_date", "date"), F("last_promotion_date", "date"),
        F("contract_end", "date", show_if=("employment_type", ("contract", "daily"))),
        F("fingerprint_id"),
        F("retirement_date", "date"),
        NOTES,
    ),
    columns=("emp_no", "full_name", "job_title", "degree", "department", "grade", "status"),
    search=("emp_no", "full_name", "mother_name", "national_id", "job_title", "specialization", "department", "division", "unit", "phone"),
    filters=("status", "degree", "employment_type", "department"),
))

_k(Kind(
    "documents", "hr", employee=False, title="subject", date="doc_date",
    fields=(
        F("doc_no", required=True), F("doc_date", "date", required=True),
        F("direction", "select", options=o(*DOC_DIRECTIONS), required=True, default="incoming"),
        F("doc_type", "select", options=o(*DOC_TYPES), required=True, default="other"),
        F("subject", required=True, wide=True), F("issuer"), F("recipient"),
        F("employee_id", "employee"), F("related_doc_id", "document"),
        F("status", "select", options=o(*DOC_STATUS), default="complete"),
        NOTES,
    ),
    columns=("doc_no", "doc_date", "direction", "doc_type", "subject", "employee_id", "status"),
    search=("doc_no", "subject", "issuer", "recipient", "notes"),
    filters=("direction", "doc_type", "status"),
))

_k(Kind(
    "personal_docs", "hr", title="paper_type", date="issue_date",
    fields=(
        EMP, F("paper_type", "combo", options=o(*PAPER_TYPES), required=True, default="appointment_order"),
        F("paper_no"), F("issue_date", "date"), F("expiry_date", "date"), F("issuer"), NOTES,
    ),
    columns=("employee_id", "paper_type", "paper_no", "issue_date", "expiry_date", "issuer"),
    search=("paper_type", "paper_no", "issuer", "notes"),
))

_k(Kind(
    "assignments", "hr", title="role", date="start_date",
    fields=(
        EMP, F("role", "select", options=o(*ASSIGN_ROLES), required=True), F("unit_name"),
        F("start_date", "date", required=True), F("end_date", "date"), F("issuer"), DOC, NOTES,
    ),
    columns=("employee_id", "role", "unit_name", "start_date", "end_date", "issuer"),
    search=("unit_name", "issuer", "notes"), filters=("role",),
))

_k(Kind(
    "leaves", "hr", title="leave_type", date="start_date",
    fields=(
        EMP, F("leave_type", "select", options=o(*LEAVE_TYPES), required=True, default="ordinary"),
        F("start_date", "date", required=True),
        F("end_date", "date", show_if=("leave_type", ("ordinary", "sick", "unpaid", "special", "study", "maternity"))),
        F("hours", "int", show_if=("leave_type", ("hourly",))),
        F("from_time", show_if=("leave_type", ("hourly",))), F("to_time", show_if=("leave_type", ("hourly",))),
        F("days", "int"), F("request_date", "date"), F("status", "select", options=o(*LEAVE_STATUS), default="pending"),
        F("approved_by"), F("resumed_date", "date"),
        F("shift", "select", options=o(*ITEM_SHIFT), default="both"), DOC, NOTES,
    ),
    columns=("employee_id", "leave_type", "start_date", "end_date", "days", "status", "resumed_date"),
    search=("approved_by", "notes"), filters=("leave_type", "status"),
))

_k(Kind(
    "attendance", "hr", title="kind", date="date",
    fields=(
        EMP, F("kind", "select", options=o(*ATT_KINDS), required=True, default="absence"), F("date", "date", required=True),
        F("days", "int", default=1, show_if=("kind", ("absence", "interruption"))),
        F("minutes", "int", show_if=("kind", ("late",))),
        F("approved", "bool", default=False), F("shift", "select", options=o(*ITEM_SHIFT), default="both"),
        F("check_in"), F("check_out"), DOC, NOTES,
    ),
    columns=("employee_id", "kind", "date", "days", "minutes", "check_in", "approved"),
    search=("notes",), filters=("kind",),
))

_k(Kind(
    "recognition", "hr", title="kind", date="date",
    fields=(
        EMP, F("kind", "select", options=o(*REC_KINDS), required=True, default="thanks"), F("date", "date", required=True),
        F("issuer"), F("reason", wide=True), F("seniority_months", "int", default=0),
        F("lifted", "bool", default=False), F("lifted_date", "date", show_if=("lifted", ("1",))), F("lifted_doc"), DOC, NOTES,
    ),
    columns=("employee_id", "kind", "date", "issuer", "reason", "lifted"),
    search=("issuer", "reason", "notes"), filters=("kind",),
))

_k(Kind(
    "promotions", "hr", title="kind", date="date",
    fields=(
        EMP, F("kind", "select", options=o(*PROMO_KINDS), required=True, default="bonus"), F("date", "date", required=True),
        F("from_grade", "int"), F("from_stage", "int"), F("to_grade", "int"), F("to_stage", "int"),
        F("old_salary", "money"), F("new_salary", "money"), DOC, NOTES,
    ),
    columns=("employee_id", "kind", "date", "from_grade", "from_stage", "to_grade", "to_stage", "new_salary"),
    search=("notes",), filters=("kind",),
))

_k(Kind(
    "transfers", "hr", title="kind", date="order_date",
    fields=(
        EMP, F("kind", "select", options=o(*TRANSFER_KINDS), required=True, default="transfer"),
        F("from_entity", required=True), F("to_entity", required=True), F("order_date", "date", required=True), F("start_date", "date"),
        DOC, NOTES,
    ),
    columns=("employee_id", "kind", "from_entity", "to_entity", "order_date", "start_date"),
    search=("from_entity", "to_entity", "notes"), filters=("kind",),
))

_k(Kind(
    "training", "hr", title="title", date="start_date",
    fields=(
        EMP, F("kind", "select", options=o(*TRAIN_KINDS), required=True, default="course"), F("title", required=True, wide=True),
        F("host"), F("location"), F("start_date", "date", required=True), F("end_date", "date"), F("result", wide=True), DOC, NOTES,
    ),
    columns=("employee_id", "kind", "title", "host", "start_date", "end_date"),
    search=("title", "host", "location", "result"), filters=("kind",),
))

_k(Kind(
    "evaluations", "hr", title="year", date=None,
    fields=(EMP, F("year", "int", required=True), F("score", "int"), F("grade", "select", options=o(*EVAL_GRADES)), F("evaluator"), NOTES),
    columns=("employee_id", "year", "score", "grade", "evaluator"), search=("evaluator", "notes"), filters=("grade",),
))

_k(Kind(
    "contracts", "hr", title="contract_no", date="start_date",
    fields=(EMP, F("contract_no"), F("start_date", "date", required=True), F("end_date", "date", required=True), F("salary", "money"), DOC, NOTES),
    columns=("employee_id", "contract_no", "start_date", "end_date", "salary"), search=("contract_no", "notes"),
))

_k(Kind(
    "retirements", "hr", title="file_status", date="retirement_date",
    fields=(EMP, F("retirement_date", "date", required=True), F("file_status", "select", options=o(*RETIRE_STATUS), default="preparing"), DOC, NOTES),
    columns=("employee_id", "retirement_date", "file_status"), search=("notes",), filters=("file_status",),
))

_k(Kind(
    "assets", "hr", title="item", date="delivered_date",
    fields=(EMP, F("item", required=True), F("serial_no"), F("delivered_date", "date", required=True), F("returned_date", "date"), F("condition"), NOTES),
    columns=("employee_id", "item", "serial_no", "delivered_date", "returned_date"), search=("item", "serial_no", "notes"),
))

_k(Kind(
    "tasks", "hr", title="title", date="due_date",
    fields=(
        F("title", required=True, wide=True), F("employee_id", "employee"), F("owner"), F("due_date", "date"),
        F("priority", "select", options=o(*TASK_PRIORITY), default="medium"), F("status", "select", options=o(*TASK_STATUS), default="open"), NOTES,
    ),
    columns=("title", "employee_id", "owner", "due_date", "priority", "status"),
    search=("title", "owner", "notes"), filters=("priority", "status"),
))

_k(Kind(
    "payroll_items", "finance", title="name", date="month",
    fields=(
        EMP, F("item_type", "select", options=o(*ITEM_TYPES), required=True, default="allowance"), F("name", required=True),
        F("amount", "money"), F("percent", "percent"), F("recurring", "bool", default=True),
        F("month", "month", show_if=("recurring", ("0",))), F("shift", "select", options=o(*ITEM_SHIFT), default="morning"), DOC, NOTES,
    ),
    columns=("employee_id", "item_type", "name", "amount", "percent", "recurring", "month", "shift"),
    search=("name", "notes"), filters=("item_type",),
))

_k(Kind(
    "advances", "finance", title="amount", date="date",
    fields=(EMP, F("amount", "money", required=True), F("date", "date", required=True),
            F("months", "int"), F("installment", "money"), F("start_month", "month"),
            F("fine_type", "select", options=o(*FINE_TYPES), default="none"),
            F("fine_value", "money", show_if=("fine_type", ("fixed", "percent"))), DOC, NOTES),
    columns=("employee_id", "amount", "date", "months", "installment", "start_month"), search=("notes",),
))

_k(Kind(
    "advance_payments", "finance", title="amount", date="date",
    fields=(F("advance_id", "int", required=True), EMP, F("amount", "money", required=True), F("date", "date", required=True), F("month", "month"), NOTES),
    columns=("employee_id", "amount", "date", "month"),
))


SQL_TYPES = {"int": "INTEGER", "money": "REAL", "percent": "REAL", "bool": "INTEGER", "employee": "INTEGER", "document": "INTEGER"}


def table_sql(kind: Kind) -> list[str]:
    cols = ["id INTEGER PRIMARY KEY AUTOINCREMENT"]
    seen = set()
    for f in kind.fields:
        if f.key in seen:
            continue
        seen.add(f.key)
        cols.append(f"{f.key} {SQL_TYPES.get(f.type, 'TEXT')}")
    cols += ["created_at TEXT", "updated_at TEXT", "created_by TEXT", "deleted_at TEXT"]
    stmts = [f"CREATE TABLE IF NOT EXISTS {kind.name} ({', '.join(cols)})"]
    if kind.employee or kind.field("employee_id"):
        stmts.append(f"CREATE INDEX IF NOT EXISTS ix_{kind.name}_emp ON {kind.name}(employee_id)")
    if kind.date:
        stmts.append(f"CREATE INDEX IF NOT EXISTS ix_{kind.name}_date ON {kind.name}({kind.date})")
    return stmts


def schema_json() -> dict:
    return {name: k.to_json() for name, k in KINDS.items()}
