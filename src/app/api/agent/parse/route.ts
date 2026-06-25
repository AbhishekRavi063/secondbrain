import { NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';
import { HfInference } from '@huggingface/inference';

const hf = new HfInference(process.env.HF_TOKEN);

export async function POST(req: Request) {
  try {
    const { command, previousCommand, localTime, projectId } = await req.json();

    if (!command) {
      return NextResponse.json({ error: 'command is required' }, { status: 400 });
    }

    const { data: teamMembers } = await supabase.from('team_members').select('id, name');
    const teamContext = teamMembers ? JSON.stringify(teamMembers) : "[]";

    const fullContext = previousCommand ? `Original Command: "${previousCommand}"\nFollow-up clarification: "${command}"` : `User command: "${command}"`;

    let parsed = {
      needsClarification: false,
      question: null,
      title: command,
      type: 'general',
      assignee_id: null,
      deadline: new Date(Date.now() + 86400000).toISOString(),
      subtasks: ["Review requirements", "Draft plan", "Execute"]
    };

    if (process.env.HF_TOKEN) {
      const prompt = `You are an AI task router for an Agentic Workspace.
${fullContext}
Current local time: ${localTime}
Available team members: ${teamContext}

${previousCommand ? "The user has provided clarification. You MUST generate the task and subtasks based on the original command and the clarification. Do NOT ask for further clarification under any circumstances. needsClarification MUST be false." : "Analyze the command(s). If the intent is too vague or critical information is missing (e.g. they say 'set a reminder' or 'do a task' but don't specify WHAT the reminder/task is about), you MUST ask for clarification."}

Return ONLY a raw JSON object (no markdown, no backticks).
Keys:
1. "needsClarification": boolean (true if too vague/missing core action, false if ready to create task).
2. "question": string (If needsClarification is true, the question to ask the user to get the missing info. Else null).
3. "title": string (Cleaned concise title. Null if needsClarification).
4. "type": "research" if the task involves researching, learning, drafting, writing, or planning (where an AI-generated document would be helpful). Otherwise "general".
5. "assignee_id": UUID of the team member explicitly mentioned, or null.
6. "deadline": ISO 8601 timestamp calculated from local time if a time/date is explicitly mentioned, else null.
7. "subtasks": Array of 3 actionable string steps for this task.

JSON:`;

      try {
        const response = await hf.chatCompletion({
          model: 'Qwen/Qwen2.5-72B-Instruct',
          messages: [{ role: "user", content: prompt }],
          max_tokens: 300,
          temperature: 0.1,
        });
        
        let text = (response.choices[0].message.content || "").trim();
        text = text.replace(/```json/g, '').replace(/```/g, '').trim();
        
        const aiParsed = JSON.parse(text);
        
        if (aiParsed.needsClarification) {
          return NextResponse.json({ success: true, needsClarification: true, question: aiParsed.question });
        }

        parsed.title = aiParsed.title || parsed.title;
        parsed.type = aiParsed.type === 'research' ? 'research' : 'general';
        parsed.assignee_id = aiParsed.assignee_id || null;
        parsed.deadline = aiParsed.deadline || null;
        if (Array.isArray(aiParsed.subtasks) && aiParsed.subtasks.length > 0) {
          parsed.subtasks = aiParsed.subtasks;
        }
      } catch (hfError) {
        console.warn("AI routing failed. Using defaults.", hfError);
      }
    }

    // Insert Task
    const { data: task, error: taskError } = await supabase.from('tasks').insert([{
      project_id: projectId || null,
      title: parsed.title,
      type: parsed.type,
      assignee_id: parsed.assignee_id,
      deadline: parsed.deadline
    }]).select().single();

    if (taskError) throw taskError;

    // Insert Subtasks
    if (parsed.subtasks.length > 0) {
      const subtaskInserts = parsed.subtasks.map((st: string) => ({
        task_id: task.id,
        title: st
      }));
      await supabase.from('subtasks').insert(subtaskInserts);
    }

    return NextResponse.json({ success: true, needsClarification: false, task });

  } catch (err: any) {
    console.error('Routing error:', err);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
