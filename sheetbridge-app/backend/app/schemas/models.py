from __future__ import annotations

from typing import Any, Literal, Optional
from pydantic import BaseModel, Field

from app.core.config import EntityType

DuplicatePolicy = Literal["skip", "update", "create"]


class AutoMapRequest(BaseModel):
    entity_type: EntityType
    headers: list[str] = Field(..., min_length=1)
    sample_rows: list[dict[str, Any]] = Field(default_factory=list)


class CleanOptions(BaseModel):
    trim_whitespace: bool = True
    normalize_email: bool = True
    title_case_names: bool = True
    normalize_phone: bool = True
    split_full_name: bool = True
    default_currency: str = "USD"


class ValidateImportRequest(BaseModel):
    entity_type: EntityType
    rows: list[dict[str, Any]] = Field(..., min_length=1)
    mapping: dict[str, str] = Field(..., description="Maps source_column -> crm_field_key (or '' to ignore)")
    duplicate_policy: DuplicatePolicy = "update"
    clean_options: CleanOptions = Field(default_factory=CleanOptions)
    ignored_rows: list[int] = Field(default_factory=list)


class CommitImportRequest(BaseModel):
    filename: str = "upload.xlsx"
    sheet_name: str = ""
    entity_type: EntityType
    rows: list[dict[str, Any]] = Field(..., min_length=1)
    mapping: dict[str, str]
    duplicate_policy: DuplicatePolicy = "update"
    clean_options: CleanOptions = Field(default_factory=CleanOptions)
    skip_invalid: bool = True
    ignored_rows: list[int] = Field(default_factory=list)


class TemplateCreateRequest(BaseModel):
    name: str = Field(..., min_length=1, max_length=100)
    entity_type: EntityType
    mapping: dict[str, str]


class TemplateUpdateRequest(BaseModel):
    name: Optional[str] = Field(default=None, min_length=1, max_length=100)
    mapping: Optional[dict[str, str]] = None


class ContactCreateRequest(BaseModel):
    first_name: str = ""
    last_name: str = ""
    email: str = Field(..., min_length=3)
    phone: str = ""
    job_title: str = ""
    company_name: str = ""
    lead_status: str = "New"
    source: str = "Manual"
    city: str = ""
    country: str = ""
    notes: str = ""


class ContactUpdateRequest(BaseModel):
    first_name: Optional[str] = None
    last_name: Optional[str] = None
    email: Optional[str] = None
    phone: Optional[str] = None
    job_title: Optional[str] = None
    company_name: Optional[str] = None
    lead_status: Optional[str] = None
    source: Optional[str] = None
    city: Optional[str] = None
    country: Optional[str] = None
    notes: Optional[str] = None


class CompanyCreateRequest(BaseModel):
    name: str = Field(..., min_length=1)
    domain: str = ""
    industry: str = ""
    size: str = ""
    phone: str = ""
    email: str = ""
    city: str = ""
    country: str = ""
    owner: str = ""
    notes: str = ""


class CompanyUpdateRequest(BaseModel):
    name: Optional[str] = None
    domain: Optional[str] = None
    industry: Optional[str] = None
    size: Optional[str] = None
    phone: Optional[str] = None
    email: Optional[str] = None
    city: Optional[str] = None
    country: Optional[str] = None
    owner: Optional[str] = None
    notes: Optional[str] = None


class DealCreateRequest(BaseModel):
    title: str = Field(..., min_length=1)
    company_name: str = ""
    contact_email: str = ""
    value: float = 0
    currency: str = "USD"
    stage: str = "New"
    close_date: str = ""
    owner: str = ""
    notes: str = ""


class DealUpdateRequest(BaseModel):
    title: Optional[str] = None
    company_name: Optional[str] = None
    contact_email: Optional[str] = None
    value: Optional[float] = None
    currency: Optional[str] = None
    stage: Optional[str] = None
    close_date: Optional[str] = None
    owner: Optional[str] = None
    notes: Optional[str] = None
