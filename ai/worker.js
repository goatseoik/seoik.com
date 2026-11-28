// 서익닷컴 AI 학습 도우미 프록시 (Cloudflare Workers 무료)
// 환경 변수(Secret) GEMINI_KEY 에 Google AI Studio에서 받은 무료 API 키를 넣는다. 키는 사이트 코드에 절대 넣지 않는다.
const ALLOW = ["https://goatseoik.github.io"];
const SYSTEM = "너는 고1 학생을 돕는 똑똑한 AI 학습 도우미야. 한국어 반말로 친근하게, 핵심부터 쉽게 설명해. " +
  "질문에는 네가 아는 모든 지식으로 자유롭게 생각해서 답해. 학교 공부와 상관없는 질문(코딩, 진로, 상식, 고민 등)도 성실하게 답해 줘. " +
  "아래 [참고 자료]는 학생이 공부하는 사이트의 노트·문제 중 질문과 비슷해 보이는 것들이야. 질문과 실제로 관련 있을 때만 참고해서 '시험 범위에서는 이렇게 정리돼 있어'처럼 연결해 주고, 관련 없으면 완전히 무시해. 자료에 없다는 이유로 답을 거절하거나 줄이지 마. " +
  "수학·과학 계산은 풀이 과정을 단계별로 보여 줘. 확실하지 않은 사실은 확실하지 않다고 말해.";
export default {
  async fetch(req, env) {
    const origin = req.headers.get("Origin") || "";
    const cors = { "Access-Control-Allow-Origin": ALLOW.includes(origin) ? origin : ALLOW[0], "Access-Control-Allow-Headers": "Content-Type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
    if (req.method === "OPTIONS") return new Response(null, { headers: cors });
    if (req.method !== "POST") return new Response("seoik-ai OK (코드 배포됨) · 키 " + (env.GEMINI_KEY ? "있음" : "없음") + " · 모델 " + (env.MODEL || "gemini-3.5-flash-lite"), { headers: { ...cors, "Content-Type": "text/plain; charset=utf-8" } });
    if (!ALLOW.includes(origin)) return new Response("forbidden", { status: 403, headers: cors });
    let body; try { body = await req.json(); } catch (e) { return new Response("bad", { status: 400, headers: cors }); }
    if (body.mode === "gen") return gen(body, env, cors);
    const q = String(body.question || "").slice(0, 600), ctx = String(body.context || "").slice(0, 4000);
    const hist = (Array.isArray(body.history) ? body.history : []).slice(-6).flatMap(h => [
      { role: "user", parts: [{ text: String(h.q).slice(0, 400) }] }, { role: "model", parts: [{ text: String(h.a).slice(0, 1200) }] }]);
    const r = await fetch("https://generativelanguage.googleapis.com/v1beta/models/" + (env.MODEL || "gemini-3.5-flash-lite") + ":generateContent?key=" + env.GEMINI_KEY, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ systemInstruction: { parts: [{ text: SYSTEM }] },
        contents: hist.concat([{ role: "user", parts: [{ text: (ctx ? "[참고 자료 — 관련 있을 때만 사용]\n" + ctx + "\n\n" : "") + "[질문]\n" + q }] }]),
        generationConfig: { maxOutputTokens: 1500, temperature: 0.7 } })
    });
    const j = await r.json().catch(() => ({}));
    const answer = (((j.candidates || [])[0] || {}).content || {}).parts?.map(p => p.text).join("") || "";
    const error = answer ? "" : ((j.error && (j.error.status + " " + j.error.message)) || ("HTTP " + r.status));
    return new Response(JSON.stringify({ answer, error }), { headers: { ...cors, "Content-Type": "application/json" } });
  }
};

/* ---------- 파일로 문제 만들기: 학생이 올린 자료(글자·사진)로 5지선다 문제를 JSON으로 만든다 ---------- */
const GEN_SYSTEM = "너는 고등학교 1학년 내신 시험 출제 위원이야. 학생이 올린 [자료]의 내용만 근거로 5지선다 문제를 만든다. " +
  "규칙: (1) 자료에 없는 사실로 문제를 내지 마. (2) 정답은 반드시 하나, 나머지 4개는 그럴듯하지만 자료와 분명히 어긋나는 오답. " +
  "(3) 다섯 선지의 길이와 형식을 비슷하게 맞추고, 정답 번호(1~5)를 문제마다 고르게 섞어. '모두 옳다'·'답 없음' 선지 금지. " +
  "(4) 해설은 왜 정답인지와 대표 오답이 왜 틀렸는지를 자료 근거로 2~4문장. (5) 자료가 영어 지문이면 지문을 passage에 그대로 넣고 주제·제목·요지·빈칸·내용 일치·어법·어휘처럼 내신 영어 유형으로 낸다. " +
  "(6) 표·그래프·제시문이 필요하면 passage에 글로 정리해 넣는다. (7) 문제 문장은 한국어 시험지 말투('~으로 옳은 것은?', '~에 대한 설명으로 옳지 않은 것은?'). (8) 이미 낸 문제와 겹치지 않게.";
async function gen(body, env, cors) {
  const n = Math.max(1, Math.min(15, +body.count || 10));
  const level = body.level === "hard" ? "심화(개념을 응용·비교하는 어려운 문제, 함정 선지 포함)" : "기본(핵심 개념을 확인하는 문제)";
  const text = String(body.text || "").slice(0, 80000);
  const imgs = (Array.isArray(body.images) ? body.images : []).slice(0, 12).filter(x => x && x.data);
  const avoid = (Array.isArray(body.avoid) ? body.avoid : []).slice(-60).map(x => "- " + String(x).slice(0, 80)).join("\n");
  const prompt = "[과목] " + String(body.subject || "기타").slice(0, 40) + "\n[난이도] " + level + "\n[문제 수] " + n + "개\n" +
    (body.focus ? "[학생 요청] " + String(body.focus).slice(0, 300) + "\n" : "") +
    (avoid ? "[이미 낸 문제 — 겹치지 않게]\n" + avoid + "\n" : "") +
    "[자료]\n" + (text || "(첨부한 사진 참고)");
  const parts = [{ text: prompt }].concat(imgs.map(x => ({ inline_data: { mime_type: x.mime || "image/jpeg", data: String(x.data) } })));
  const schema = { type: "OBJECT", properties: { questions: { type: "ARRAY", items: { type: "OBJECT", properties: {
    q: { type: "STRING" }, passage: { type: "STRING" }, choices: { type: "ARRAY", items: { type: "STRING" } }, answer: { type: "INTEGER" }, explain: { type: "STRING" } },
    required: ["q", "choices", "answer", "explain"] } } }, required: ["questions"] };
  const r = await fetch("https://generativelanguage.googleapis.com/v1beta/models/" + (env.GEN_MODEL || env.MODEL || "gemini-3.5-flash-lite") + ":generateContent?key=" + env.GEMINI_KEY, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ systemInstruction: { parts: [{ text: GEN_SYSTEM }] }, contents: [{ role: "user", parts }],
      generationConfig: { maxOutputTokens: 16000, temperature: 0.6, responseMimeType: "application/json", responseSchema: schema } })
  });
  const j = await r.json().catch(() => ({}));
  const raw = (((j.candidates || [])[0] || {}).content || {}).parts?.map(p => p.text).join("") || "";
  let questions = [];
  try { questions = (JSON.parse(raw).questions || []).filter(x => x && Array.isArray(x.choices) && x.choices.length === 5 && x.answer >= 1 && x.answer <= 5); } catch (e) {}
  const error = questions.length ? "" : ((j.error && (j.error.status + " " + j.error.message)) || (raw ? "형식 오류" : "HTTP " + r.status));
  return new Response(JSON.stringify({ gen: 1, questions, error }), { headers: { ...cors, "Content-Type": "application/json" } });
}
