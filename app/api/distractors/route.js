export const dynamic = "force-dynamic";
/**
 * POST { text, sentence } -> { options: [a,b,c,d], answerIndex }
 * Uses LLM_URL if set; otherwise returns null to trigger client fallback.
 */
export async function POST(req){
  try{
    const { text="", sentence="" } = await req.json();
    const url = process.env.LLM_URL;
    if(!url) return Response.json({ options:null }, { status:200 });
    const prompt = [
      "From the provided TEXT and SENTENCE, pick a single key term from the SENTENCE,",
      "produce a 4-option multiple choice list (short tokens, 1-3 words),",
      "one correct (from sentence), three plausible distractors (from TEXT),",
      "return strictly JSON: {\"options\":[\"A\",\"B\",\"C\",\"D\"],\"answerIndex\":0}",
      "",
      "TEXT:", text.slice(0,6000),
      "SENTENCE:", sentence
    ].join("\n");
    const r = await fetch(url, {
      method: "POST", headers: { "Content-Type":"application/json" },
      body: JSON.stringify({ model:"local", prompt, max_tokens:200, temperature:0.2 }),
      cache: "no-store"
    });
    if(!r.ok) return Response.json({ options:null }, { status:200 });
    const data = await r.json();
    const raw = (data?.choices?.[0]?.text||"").trim();
    try{
      const parsed = JSON.parse(raw.replace(/```json|```/g,"").trim());
      if(Array.isArray(parsed.options) && typeof parsed.answerIndex==="number"){
        return Response.json(parsed);
      }
    }catch{}
    return Response.json({ options:null }, { status:200 });
  }catch(e){
    return Response.json({ options:null }, { status:200 });
  }
}
