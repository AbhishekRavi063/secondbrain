import { NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';
import { HfInference } from '@huggingface/inference';

// Initialize Hugging Face client
const hf = new HfInference(process.env.HF_TOKEN);

export async function POST(req: Request) {
  try {
    const { content, projectId } = await req.json();

    if (!content) {
      return NextResponse.json({ error: 'Content is required' }, { status: 400 });
    }

    let embedding = null;

    // Check if we have an HF token configured
    if (process.env.HF_TOKEN) {
      try {
        const response = await hf.featureExtraction({
          model: "sentence-transformers/all-MiniLM-L6-v2",
          inputs: content,
        });
        
        // The API returns either an array of numbers or nested arrays depending on input
        // We ensure it's a flat array for the embedding column
        embedding = Array.isArray(response) && Array.isArray(response[0]) 
          ? response[0] 
          : response;
          
      } catch (embeddingError) {
        console.warn("Failed to generate embedding, but continuing save:", embeddingError);
      }
    } else {
      console.warn("No HF_TOKEN found, skipping embedding generation.");
    }

    // Save to Supabase
    const { data, error } = await supabase
      .from('captures')
      .insert([
        {
          content,
          project_id: projectId || null,
          embedding: embedding, // This can be null if HF is not set up yet
        }
      ])
      .select()
      .single();

    if (error) {
      console.error('Supabase Error:', error);
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json(data);

  } catch (err) {
    console.error('Unexpected error:', err);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
