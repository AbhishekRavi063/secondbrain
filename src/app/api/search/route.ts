import { NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';
import { HfInference } from '@huggingface/inference';

const hf = new HfInference(process.env.HF_TOKEN);

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const query = searchParams.get('q');
  const projectId = searchParams.get('projectId') || null;

  if (!query) {
    return NextResponse.json({ error: 'Query is required' }, { status: 400 });
  }

  try {
    let embedding = null;

    if (process.env.HF_TOKEN) {
      const response = await hf.featureExtraction({
        model: "sentence-transformers/all-MiniLM-L6-v2",
        inputs: query,
      });
      embedding = Array.isArray(response) && Array.isArray(response[0]) ? response[0] : response;
    } else {
      return NextResponse.json({ error: 'HF_TOKEN not configured for AI search.' }, { status: 500 });
    }

    // Call the Postgres function
    const { data, error } = await supabase.rpc('match_captures', {
      query_embedding: embedding,
      match_threshold: 0.1, // Set lower threshold for broader concept matching
      match_count: 15,
      filter_project_id: projectId
    });

    if (error) {
      console.error('Supabase Search Error:', error);
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    // Map the returned properties to match the Capture type (match_captures returns 'similarity' too)
    const formattedData = data.map((row: any) => ({
      id: row.id,
      project_id: row.project_id,
      content: row.content,
      // For search results, we might not have exact created_at from the simple RPC, 
      // but we can just use a placeholder if we didn't select it in SQL. 
      // Actually, let's fetch created_at inside the RPC or just omit it for search results in the UI.
      // We will just return what the RPC gives.
      similarity: row.similarity
    }));

    return NextResponse.json(formattedData);

  } catch (err: any) {
    console.error('Unexpected error during search:', err);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
