/**
 * Salesforce Client — PRD Section 7.2
 *
 * Auth: Username + Password + Security Token (PRD Section 2.1)
 * Fallback: OAuth2 Client Credentials
 *
 * Exports: getConnection, executeSFQuery, describeSFObject,
 *          describeGlobal, bulkUpdateRecords
 */

import jsforce, { type Connection } from 'jsforce';
import type { SFObjectSchema, SFQueryResult, SalesforceRecord } from '@/types';

let connection: Connection | null = null;
let tokenExpiry = 0;

/**
 * Get an authenticated Salesforce connection.
 * Cached with 1.5hr TTL.
 */
export async function getConnection(): Promise<Connection> {
  if (connection && connection.accessToken && Date.now() < tokenExpiry) {
    return connection;
  }

  const loginUrl = process.env.SALESFORCE_LOGIN_URL || 'https://login.salesforce.com';

  // Method 1: Username + Password + Security Token
  const username = process.env.SALESFORCE_USERNAME;
  const password = process.env.SALESFORCE_PASSWORD;
  const securityToken = process.env.SALESFORCE_SECURITY_TOKEN || '';

  if (username && password) {
    try {
      const conn = new jsforce.Connection({ loginUrl });
      await conn.login(username, password + securityToken);
      connection = conn;
      tokenExpiry = Date.now() + 1.5 * 60 * 60 * 1000;
      console.log('Connected via Password auth, instance:', conn.instanceUrl);
      return connection;
    } catch (err) {
      console.warn('Password auth failed:', err instanceof Error ? err.message : String(err));
    }
  }

  // Method 2: OAuth2 Client Credentials
  const clientId = process.env.SF_CLIENT_ID;
  const clientSecret = process.env.SF_CLIENT_SECRET;

  if (clientId && clientSecret) {
    try {
      const tokenUrl = `${loginUrl}/services/oauth2/token`;
      const params = new URLSearchParams({
        grant_type: 'client_credentials',
        client_id: clientId,
        client_secret: clientSecret,
      });

      const response = await fetch(tokenUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: params.toString(),
      });

      if (response.ok) {
        const authData = (await response.json()) as { instance_url: string; access_token: string };
        connection = new jsforce.Connection({
          instanceUrl: authData.instance_url,
          accessToken: authData.access_token,
        });
        tokenExpiry = Date.now() + 1.5 * 60 * 60 * 1000;
        console.log('Connected via Client Credentials, instance:', authData.instance_url);
        return connection;
      } else {
        const errData = (await response.json()) as { error_description?: string };
        console.warn('Client Credentials failed:', errData.error_description);
      }
    } catch (err) {
      console.warn('Client Credentials error:', err instanceof Error ? err.message : String(err));
    }
  }

  throw new Error('All Salesforce auth methods failed. Check .env credentials.');
}

/**
 * Execute a SOQL query and return results.
 */
export async function executeSFQuery(soql: string): Promise<SFQueryResult> {
  const conn = await getConnection();
  const result = await conn.query(soql);
  const records = result.records.map((record) => {
    const clean = { ...record } as SalesforceRecord;
    delete (clean as { attributes?: unknown }).attributes;
    return clean;
  });
  return { records, totalSize: result.totalSize };
}

/**
 * Get the schema/fields of a single Salesforce object.
 */
export async function describeSFObject(objectName: string): Promise<SFObjectSchema> {
  const conn = await getConnection();
  const meta = await conn.sobject(objectName).describe();
  return {
    label: meta.label,
    custom: meta.custom,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    fields: meta.fields.map((f: any) => ({
      name: f.name,
      label: f.label,
      type: f.type,
      createable: f.createable,
      updateable: f.updateable,
      referenceTo: f.referenceTo || [],
      relationshipName: f.relationshipName || null,
      picklistValues: (f.picklistValues || []).map((p: { value: string }) => p.value),
      nillable: f.nillable,
      custom: f.custom,
    })),
    childRelationships: (meta.childRelationships || [])
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      .filter((r: any) => r.relationshipName)
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      .map((r: any) => ({
        childObject: r.childSObject,
        field: r.field,
        relationshipName: r.relationshipName,
      })),
  };
}

/**
 * Get all queryable objects in the org.
 * Used for schema bootstrap.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function describeGlobal(): Promise<any> {
  const conn = await getConnection();
  return await conn.describeGlobal();
}

/**
 * Bulk update multiple records.
 */
export async function bulkUpdateRecords(
  objectName: string,
  updates: SalesforceRecord[]
): Promise<unknown> {
  const conn = await getConnection();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const results = await conn.sobject(objectName).update(updates as any);
  return results;
}
