// Salesforce field descriptor
export interface SFField {
  name: string;
  label: string;
  type: string;
  createable: boolean;
  updateable: boolean;
  referenceTo: string[];
  relationshipName: string | null;
  picklistValues: string[];
  nillable: boolean;
  custom: boolean;
}

// Salesforce child relationship
export interface SFChildRelationship {
  childObject: string;
  field: string;
  relationshipName: string;
}

// Full object schema (as stored in schemaMap)
export interface SFObjectSchema {
  label: string;
  custom: boolean;
  fields: SFField[];
  childRelationships: SFChildRelationship[];
}

// Named schema map { ObjectAPIName: SFObjectSchema }
export type SchemaMap = Record<string, SFObjectSchema>;

// Graph node
export interface GraphNode {
  parents: GraphEdge[];
  children: GraphEdge[];
}

export interface GraphEdge {
  object: string;
  via: string;
  relationship?: string;
  label?: string;
  direction?: 'parent' | 'child';
}

// Relationship graph { ObjectAPIName: GraphNode }
export type RelationshipGraph = Record<string, GraphNode>;

// Schema cache structure
export interface SchemaCache {
  schemaMap: SchemaMap;
  graph: RelationshipGraph;
  cachedAt: number;
}

// Intent classification result
export interface Intent {
  type: string;
  displayMode: DisplayMode;
  queryStructure: 'single-step' | 'multi-step' | 'schema-lookup';
  confidence: 'high' | 'default';
}

// Display mode options
export type DisplayMode =
  | 'table'
  | 'stat'
  | 'comparison'
  | 'ranked-table'
  | 'summary'
  | 'schema-info';

// Query plan linkage
export interface PlanLinkage {
  fromField: string;
  toStep: string;
  toField: string;
  polarity: 'matches' | 'does-not-match';
}

// Query plan step
export interface PlanStep {
  stepId: string;
  stepName: string;
  object: string;
  fields: string[];
  filters: string | null;
  limit: number | null;
  sortBy: string | null;
  rankMode: 'top-n' | 'max' | 'min' | null;
  rankN: number | null;
  linkages: PlanLinkage[];
  _soql?: string;
}

// Full query plan
export interface QueryPlan {
  queryType: 'single-step' | 'multi-step';
  intent?: string;
  displayMode: DisplayMode;
  naturalSummary: string;
  steps: PlanStep[];
  outputMode: 'grouped' | 'flat' | 'separate' | 'column-blocks';
  autoFill?: boolean;
  _fallbackSoql?: string;
}

// SOQL log entry
export interface SOQLLogEntry {
  stepName: string;
  soql: string;
  count?: number;
  error?: string;
}

// Step result block
export interface StepResult {
  stepName: string;
  records: SalesforceRecord[];
  mode: string;
  object?: string;
}

// Generic Salesforce record (key-value pairs)
export type SalesforceRecord = Record<string, unknown>;

// Query API response
export interface QueryResponse {
  mode: 'single-step' | 'multi-step' | 'schema-info';
  displayMode: DisplayMode;
  plan?: QueryPlan;
  soql?: string;
  soqlLog: SOQLLogEntry[];
  results: StepResult[];
  records: SalesforceRecord[];
  count: number;
  columns?: string[];
  object?: string;
  naturalSummary: string;
  answer?: SchemaAnswer;
}

// Schema answer types
export type SchemaAnswerType =
  | 'all-fields'
  | 'custom-fields'
  | 'picklist-values'
  | 'relationships'
  | 'not-found';

export interface SchemaAnswer {
  type: SchemaAnswerType;
  object?: string;
  fields?: SFField[];
  field?: string;
  values?: string[];
  graph?: GraphNode;
  message?: string;
}

// AI summary structure
export interface AISummary {
  summary: string;
  keyNumber: string;
  insights: string[];
  redFlags: string[];
  nextQuery: string;
  suggestedAction: string;
}

// Email draft
export interface EmailDraft {
  leadId: string;
  firstName: string;
  emailSubject: string;
  emailBody: string;
}

// Anomaly detection result
export interface AnomalyResult {
  hasAnomalies: boolean;
  anomalies?: Anomaly[];
}

export interface Anomaly {
  type: 'spam' | 'duplicate' | 'data_quality' | 'outlier' | 'suspicious';
  severity: 'high' | 'medium' | 'low';
  description: string;
  affectedIds: string[];
  suggestedAction: string;
}

// Query history item
export interface HistoryItem {
  query: string;
  timestamp: string;
}

// Saved workflow
export interface SavedWorkflow {
  name: string;
  query: string;
}

// Salesforce query result from jsforce
export interface SFQueryResult {
  records: SalesforceRecord[];
  totalSize: number;
}
