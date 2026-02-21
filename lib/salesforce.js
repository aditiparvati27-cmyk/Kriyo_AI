import jsforce from 'jsforce';

let connection = null;
let tokenExpiry = 0;

async function getConnection() {
    // Return cached connection if still valid (tokens last ~2 hours)
    if (connection && connection.accessToken && Date.now() < tokenExpiry) {
        return connection;
    }

    const loginUrl = process.env.SALESFORCE_LOGIN_URL || 'https://login.salesforce.com';
    const tokenUrl = `${loginUrl}/services/oauth2/token`;
    const clientId = process.env.SF_CLIENT_ID;
    const clientSecret = process.env.SF_CLIENT_SECRET;

    if (!clientId || !clientSecret) {
        throw new Error('Missing SF_CLIENT_ID or SF_CLIENT_SECRET in environment variables');
    }

    // Try Client Credentials flow first (no username/password needed)
    let authData = null;

    try {
        console.log('Trying OAuth2 Client Credentials flow...');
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
            authData = await response.json();
            console.log('✅ Connected via Client Credentials flow');
        } else {
            const errData = await response.json();
            console.log('Client Credentials failed:', errData.error, '- Trying password flow...');
        }
    } catch (err) {
        console.log('Client Credentials error:', err.message, '- Trying password flow...');
    }

    // Fallback: OAuth2 Username-Password flow with the new client_id
    if (!authData) {
        const params = new URLSearchParams({
            grant_type: 'password',
            client_id: clientId,
            client_secret: clientSecret,
            username: process.env.SALESFORCE_USERNAME,
            password: process.env.SALESFORCE_PASSWORD + process.env.SALESFORCE_SECURITY_TOKEN,
        });

        const response = await fetch(tokenUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: params.toString(),
        });

        if (!response.ok) {
            const errorData = await response.json();
            throw new Error(`Salesforce auth failed: ${errorData.error_description || errorData.error}`);
        }

        authData = await response.json();
        console.log('✅ Connected via Password flow');
    }

    connection = new jsforce.Connection({
        instanceUrl: authData.instance_url,
        accessToken: authData.access_token,
    });

    // Set token expiry to 1.5 hours from now (tokens last ~2h)
    tokenExpiry = Date.now() + (1.5 * 60 * 60 * 1000);

    console.log('   Instance:', authData.instance_url);
    return connection;
}

export async function executeSFQuery(soql) {
    const conn = await getConnection();
    const result = await conn.query(soql);
    return {
        records: result.records.map((r) => {
            const { attributes, ...fields } = r;
            return fields;
        }),
        totalSize: result.totalSize,
        done: result.done,
    };
}

export async function describeSFObject(objectName) {
    const conn = await getConnection();
    const meta = await conn.sobject(objectName).describe();
    const fields = meta.fields.map((f) => ({
        name: f.name,
        label: f.label,
        type: f.type,
        filterable: f.filterable,
    }));
    return { name: meta.name, label: meta.label, fields };
}

export async function bulkUpdateRecords(objectName, records) {
    const conn = await getConnection();
    const results = await conn.sobject(objectName).update(records);
    return results;
}

export async function testConnection() {
    try {
        const conn = await getConnection();
        const result = await conn.query('SELECT Id, FirstName, LastName FROM Lead LIMIT 5');
        return {
            success: true,
            records: result.records,
            totalSize: result.totalSize,
            instanceUrl: conn.instanceUrl,
        };
    } catch (error) {
        return { success: false, error: error.message };
    }
}
