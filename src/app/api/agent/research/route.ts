import { NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';
import { HfInference } from '@huggingface/inference';

const hf = new HfInference(process.env.HF_TOKEN);

export async function POST(req: Request) {
  try {
    const { taskId, topic } = await req.json();

    if (!taskId || !topic) {
      return NextResponse.json({ error: 'taskId and topic are required' }, { status: 400 });
    }

    if (!process.env.HF_TOKEN) {
      return NextResponse.json({ error: 'HF_TOKEN not configured' }, { status: 500 });
    }

    // Fetch all Molecules (subtasks) for this Atom
    const { data: subtasks } = await supabase.from('subtasks').select('title').eq('task_id', taskId);
    const subtaskContext = subtasks && subtasks.length > 0 
      ? `\n\nCRITICAL REQUIREMENT: You MUST explicitly include and mention the following sub-components (Molecules) in your draft, even if they seem unrelated (these are direct user commands):\n${subtasks.map(s => `- ${s.title}`).join('\n')}` 
      : "";

    // Agent Prompt: We use a lightweight instruction model to do basic research.
    const prompt = `You are a helpful AI research assistant. Provide a brief 2-3 paragraph head start on the following topic. Include key points or references they can start with.\n\nIMPORTANT: Do NOT use any Markdown formatting! Do not use asterisks (*) for bold/lists, do not use hashes (#) for headers. Output ONLY plain, unformatted text with regular line breaks. Keep the entire response extremely concise (under 400 words) so it does not cut off!\n\nTopic: ${topic}${subtaskContext}\n\nResearch Brief:`;

    let generatedText = "";
    
    try {
      const response = await hf.chatCompletion({
        model: 'Qwen/Qwen2.5-72B-Instruct',
        messages: [
          { role: "user", content: prompt }
        ],
        max_tokens: 600,
        temperature: 0.7,
      });
      
      generatedText = (response.choices[0].message.content || "").trim();
    } catch (hfError) {
      console.warn("Hugging Face API failed (Free tier overload). Falling back to mock data.", hfError);
      
      // Fallback response for prototype presentation
      generatedText = `[Prototype Fallback]\n\nBased on my initial research for "${topic}", here are a few key points to get you started:\n\n1. Market Overview: The current landscape is highly fragmented with several emerging players leveraging AI to streamline workflows.\n2. Technical Requirements: Most solutions require robust vector databases (like pgvector) and lightweight generative models.\n3. Next Steps: I recommend compiling a list of direct competitors and analyzing their pricing models.\n\nLet me know if you want me to dive deeper into any of these areas!`;
    }

    // Save the agent's work back to Supabase
    const { data, error } = await supabase
      .from('agent_work')
      .upsert(
        {
          task_id: taskId,
          content: generatedText
        },
        { onConflict: 'task_id' }
      )
      .select()
      .single();

    if (error) {
      console.error('Supabase Error saving agent work:', error);
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ success: true, data });

  } catch (err: any) {
    console.error('Unexpected error:', err);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
