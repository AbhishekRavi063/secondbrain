import { NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';

export async function GET() {
    const { data: task } = await supabase.from('tasks').select('id, title').eq('type', 'research').order('created_at', { ascending: false }).limit(1).single();
    if (!task) return NextResponse.json({ error: "No research task" });
    
    // Check if agent_work already exists
    const { data: existing } = await supabase.from('agent_work').select('*').eq('task_id', task.id).single();
    if (existing) return NextResponse.json({ existing_agent_work: existing });

    const generatedText = "Mock text for testing...";
    const { data, error } = await supabase.from('agent_work').insert([{ task_id: task.id, content: generatedText }]).select().single();
    
    return NextResponse.json({ task, insert_data: data, insert_error: error });
}
