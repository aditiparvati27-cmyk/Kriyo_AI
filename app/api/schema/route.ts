import { NextResponse } from 'next/server';
import { describeSFObject } from '@/lib/salesforce';

export async function GET(request: Request): Promise<NextResponse> {
  try {
    const { searchParams } = new URL(request.url);
    const object = searchParams.get('object') || 'Lead';

    const schema = await describeSFObject(object);
    return NextResponse.json(schema);
  } catch (error) {
    console.error('Schema error:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to get schema' },
      { status: 500 }
    );
  }
}
