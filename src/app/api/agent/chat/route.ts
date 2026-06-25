import { NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';
import { HfInference } from '@huggingface/inference';

const hf = new HfInference(process.env.HF_TOKEN);

export async function POST(req: Request) {
  try {
    const { taskId, message, history, headStart } = await req.json();

    if (!taskId || !message) {
      return NextResponse.json({ error: 'taskId and message are required' }, { status: 400 });
    }

    // 1. Save user message to DB immediately
    await supabase.from('task_chats').insert([{ task_id: taskId, role: 'user', content: message }]);

    let finalChatResponse = "";
    let finalNewDraft: string | null = null;

    if (!process.env.HF_TOKEN) {
      finalChatResponse = "I have updated the document for you! (Simulated)";
      finalNewDraft = (headStart || "") + "\n\n[Agent added this text to your canvas!]";
    } else {
      const messages = [
        { role: "system", content: "You are a brilliant AI Copilot assisting the user with a document. You MUST reply with ONLY a raw JSON object containing 'chatResponse' (what you say to the user) and 'newDraft' (the entire updated document if changes were requested, otherwise null). IMPORTANT: DO NOT use any Markdown formatting in the document draft! Do not use asterisks (*) or hashes (#). Output ONLY plain, unformatted text for the newDraft." }
      ];

      if (history && history.length > 0) {
        history.forEach((msg: any) => {
          messages.push({ role: msg.role === 'ai' ? 'assistant' : 'user', content: msg.content });
        });
      }

      const prompt = `Current Document Draft:
---
${headStart || '[Empty Document]'}
---

User Message: "${message}"

Remember, return ONLY JSON.
Example format:
{
  "chatResponse": "I've added the pricing section as you requested.",
  "newDraft": "The complete updated document text goes here..."
}
JSON:`;

      messages.push({ role: "user", content: prompt });

      try {
        const response = await hf.chatCompletion({
          model: 'Qwen/Qwen2.5-72B-Instruct',
          messages: messages as any,
          max_tokens: 1500,
          temperature: 0.2,
        });
        
        let generatedText = (response.choices[0].message.content || "").trim();
        generatedText = generatedText.replace(/```json/g, '').replace(/```/g, '').trim();
        
        const parsed = JSON.parse(generatedText);
        finalChatResponse = parsed.chatResponse || "Here is my response.";
        finalNewDraft = parsed.newDraft || null;
      } catch (hfError) {
        console.warn("AI failed to return valid JSON. Falling back.", hfError);
        finalChatResponse = "I'm having trouble editing the document directly right now. Please try again.";
        finalNewDraft = null;
      }
    }

    // 2. Save AI chat response to DB
    const { data: aiData, error: aiError } = await supabase
      .from('task_chats')
      .insert([{ task_id: taskId, role: 'ai', content: finalChatResponse }])
      .select()
      .single();

    if (aiError) throw aiError;

    // 3. Update the document draft in DB if the AI provided one
    if (finalNewDraft) {
      // check if agent_work exists
      const { data: existingWork } = await supabase.from('agent_work').select('id').eq('task_id', taskId).single();
      if (existingWork) {
        await supabase.from('agent_work').update({ content: finalNewDraft }).eq('task_id', taskId);
      } else {
        await supabase.from('agent_work').insert([{ task_id: taskId, content: finalNewDraft }]);
      }
    }

    return NextResponse.json({ success: true, data: aiData, newDraft: finalNewDraft });

  } catch (err: any) {
    console.error('Unexpected error:', err);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
