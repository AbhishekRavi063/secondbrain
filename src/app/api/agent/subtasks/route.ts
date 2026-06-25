import { NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';
import { HfInference } from '@huggingface/inference';

const hf = new HfInference(process.env.HF_TOKEN);

export async function POST(req: Request) {
  try {
    const { taskId, topic, localTime } = await req.json();

    if (!taskId || !topic) {
      return NextResponse.json({ error: 'taskId and topic are required' }, { status: 400 });
    }

    let subtasksArray: string[] = [];
    let extractedDeadline: string | null = null;

    if (!process.env.HF_TOKEN) {
      subtasksArray = ["Define scope", "Draft initial plan", "Review with team"];
    } else {
      const prompt = `You are an AI task analyzer. 
Analyze the following task: "${topic}".
The current local time of the user is: ${localTime}.

You must return ONLY a raw JSON object with absolutely NO markdown formatting or backticks.
The JSON must have two keys:
1. "subtasks": An array of 3 logical, actionable string subtasks.
2. "deadline": If the user's task mentions a specific time (e.g., "at 2pm", "in 5 minutes", "tomorrow"), calculate the absolute ISO 8601 timestamp for that deadline based on the current local time provided above. If no time is implied, return null.

Example format:
{
  "subtasks": ["task 1", "task 2", "task 3"],
  "deadline": "2026-06-25T14:00:00Z"
}

Task: ${topic}
JSON:`;

      try {
        const response = await hf.chatCompletion({
          model: 'Qwen/Qwen2.5-72B-Instruct',
          messages: [{ role: "user", content: prompt }],
          max_tokens: 250,
          temperature: 0.1,
        });
        
        let generatedText = (response.choices[0].message.content || "").trim();
        generatedText = generatedText.replace(/```json/g, '').replace(/```/g, '').trim();
        
        const parsed = JSON.parse(generatedText);
        subtasksArray = parsed.subtasks || ["Research requirements", "Begin execution", "Final review"];
        extractedDeadline = parsed.deadline || null;
      } catch (hfError) {
        console.warn("Hugging Face API failed or returned bad JSON. Using fallback.", hfError);
        subtasksArray = ["Research requirements", "Begin execution", "Final review"];
      }
    }

    // Insert subtasks into Supabase
    const inserts = subtasksArray.map(st => ({
      task_id: taskId,
      title: st
    }));

    const { data, error } = await supabase.from('subtasks').insert(inserts).select();
    if (error) throw error;

    // Update the task deadline if the AI found one
    if (extractedDeadline) {
      // Validate it's a real date string
      const d = new Date(extractedDeadline);
      if (!isNaN(d.getTime())) {
        await supabase.from('tasks').update({ deadline: d.toISOString() }).eq('id', taskId);
      }
    }

    return NextResponse.json({ success: true, data, deadline: extractedDeadline });

  } catch (err: any) {
    console.error('Unexpected error:', err);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
