/**
 * Salesforce Client — PRD Section 7.2
 * 
 * PRD specifies Salesforce MCP server for operations. Current implementation
 * uses jsforce directly (more stable than beta MCP). The API surface matches
 * the PRD's MCP wrapper: executeSFQuery, describeSFObject, bulkUpdateRecords.
 * 
 * Auth: Username + Password + Security Token (PRD Section 2.1)
 * Fallback: OAuth2 Client Credentials if available
 */

import jsforce from 'jsforce';

let connection = null;
let tokenExpiry = 0;

/**
 * Get an authenticated Salesforce connection.
 * Tries Password + Security Token first (simple, as per PRD).
 * Falls back to OAuth2 Client Credentials if configured.
 */
async function getConnection() {
    // Return cached connection if still valid
    if (connection && connection.accessToken && Date.now() < tokenExpiry) {
        return connection;
    }

    const loginUrl = process.env.SALESFORCE_LOGIN_URL || 'https://login.salesforce.com';

    // ─── Method 1: Username + Password + Security Token (PRD recommended) ───
    const username = process.env.SALESFORCE_USERNAME;
    const password = process.env.SALESFORCE_PASSWORD;
    const securityToken = process.env.SALESFORCE_SECURITY_TOKEN || '';

    if (username && password) {
        try {
            console.log('Trying Username + Password + Security Token auth...');
            const conn = new jsforce.Connection({ loginUrl });
            await conn.login(username, password + securityToken);
            connection = conn;
            tokenExpiry = Date.now() + (1.5 * 60 * 60 * 1000);
            console.log('✅ Connected via Password auth');
            console.log('   Instance:', conn.instanceUrl);
            return connection;
        } catch (err) {
            console.warn('Password auth failed:', err.message);
        }
    }

    // ─── Method 2: OAuth2 Client Credentials (fallback) ───
    const clientId = process.env.SF_CLIENT_ID;
    const clientSecret = process.env.SF_CLIENT_SECRET;

    if (clientId && clientSecret) {
        try {
            console.log('Trying OAuth2 Client Credentials flow...');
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
                const authData = await response.json();
                connection = new jsforce.Connection({
                    instanceUrl: authData.instance_url,
                    accessToken: authData.access_token,
                });
                tokenExpiry = Date.now() + (1.5 * 60 * 60 * 1000);
                console.log('✅ Connected via Client Credentials flow');
                console.log('   Instance:', authData.instance_url);
                return connection;
            } else {
                const errData = await response.json();
                console.warn('Client Credentials failed:', errData.error_description);
            }
        } catch (err) {
            console.warn('Client Credentials error:', err.message);
        }
    }

    throw new Error('All Salesforce auth methods failed. Check .env credentials.');
}

/**
 * Execute a SOQL query and return results.
 * Equivalent to MCP sf_query tool.
 */
export async function executeSFQuery(soql) {
    const conn = await getConnection();
    const result = await conn.query(soql);
    // Strip Salesforce metadata from records
    const records = result.records.map(record => {
        const clean = { ...record };
        delete clean.attributes;
        return clean;
    });
    return { records, totalSize: result.totalSize };
}

/**
 * Get the schema/fields of a Salesforce object.
 * Equivalent to MCP sf_describe tool.
 */
export async function describeSFObject(objectName) {
    const conn = await getConnection();
    const meta = await conn.sobject(objectName).describe();
    return {
        name: meta.name,
        label: meta.label,
        fields: meta.fields.map(f => ({
            name: f.name,
            label: f.label,
            type: f.type,
            createable: f.createable,
            updateable: f.updateable,
        })),
    };
}

/**
 * Bulk update multiple records.
 * Equivalent to MCP sf_bulk_update tool.
 */
export async function bulkUpdateRecords(objectName, updates) {
    const conn = await getConnection();
    const results = await conn.sobject(objectName).update(updates);
    return results;
}
