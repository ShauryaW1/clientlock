const chatFab = document.getElementById("chatFab");
const chatWidget = document.getElementById("chatWidget");
const chatClose = document.getElementById("chatClose");
const chatForm = document.getElementById("chatForm");
const chatInput = document.getElementById("chatInput");
const chatLog = document.getElementById("chatLog");

let history = [];
let lead = { name: "", phone: "", trade: "", suburb: "", need: "", source: "chat_widget" };

function addBubble(text, who) {
  const row = document.createElement("div");
  row.className = `chatRow ${who}`;
  const bubble = document.createElement("div");
  bubble.className = `chatBubble ${who}`;
  bubble.textContent = text;
  row.appendChild(bubble);
  chatLog.appendChild(row);
  chatLog.scrollTop = chatLog.scrollHeight;
}

function openChat() {
  chatWidget.setAttribute("aria-hidden", "false");
  chatWidget.classList.add("isOpen");
  chatInput.focus();

  if (chatLog.childElementCount === 0) {
    addBubble("Hi. What trade are you in and what do you want this to handle first: missed calls, web enquiries, or both?", "ai");
  }
}

function closeChat() {
  chatWidget.setAttribute("aria-hidden", "true");
  chatWidget.classList.remove("isOpen");
}

function looksLikePhone(text) {
  const t = text.replace(/\s+/g, "");
  return /(\+?64|0)\d{8,11}/.test(t);
}

function extractPhone(text) {
  const t = text.replace(/\s+/g, "");
  const m = t.match(/(\+?64|0)\d{8,11}/);
  return m ? m[0] : "";
}

function nextMissingLeadField() {
  if (!lead.name) return "name";
  if (!lead.phone) return "phone";
  if (!lead.trade) return "trade";
  if (!lead.suburb) return "suburb";
  if (!lead.need) return "need";
  return "";
}

async function saveLead() {
  const res = await fetch("/api/lead", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(lead)
  });
  const out = await res.json().catch(() => ({}));
  return !!(res.ok && out.ok);
}

function maybeExtractLead(text) {
  const lower = text.toLowerCase();

  if (!lead.phone && looksLikePhone(text)) lead.phone = extractPhone(text);

  if (!lead.trade) {
    const trades = ["plumber", "electrician", "hvac", "heat pump", "roofer", "builder", "drainlayer"];
    for (const t of trades) {
      if (lower.includes(t)) {
        lead.trade = t === "heat pump" ? "HVAC / Heat Pumps" : t.charAt(0).toUpperCase() + t.slice(1);
        break;
      }
    }
  }

  if (!lead.need && text.length >= 10 && !looksLikePhone(text)) {
    lead.need = text;
  }
}

function intentToBook(text) {
  const t = text.toLowerCase();
  return t.includes("demo") || t.includes("book") || t.includes("call me") || t.includes("contact") || t.includes("price");
}

async function askAI(message) {
  const res = await fetch("/api/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ message, history })
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) return { ok: false, error: data.error || "Request failed" };
  return { ok: true, reply: data.reply || "" };
}

chatFab?.addEventListener("click", openChat);
chatClose?.addEventListener("click", closeChat);

chatForm?.addEventListener("submit", async (e) => {
  e.preventDefault();

  const message = chatInput.value.trim();
  if (!message) return;

  chatInput.value = "";
  addBubble(message, "user");

  maybeExtractLead(message);

  const wants = intentToBook(message) || looksLikePhone(message);

  if (wants) {
    const missing = nextMissingLeadField();
    if (missing) {
      const prompts = {
        name: "Sweet. What is your full name?",
        phone: "What is the best phone number to reach you on?",
        trade: "What trade are you in?",
        suburb: "Which suburb are you based in?",
        need: "What do you want handled first: missed calls, web enquiries, or quote booking?"
      };
      addBubble(prompts[missing], "ai");
      return;
    }

    const ok = await saveLead();
    if (ok) {
      addBubble("Done. I have your details. We will reach out to book a time.", "ai");
      addBubble(`Summary: ${lead.trade}, ${lead.suburb}. Need: ${lead.need}`, "ai");
      return;
    }

    addBubble("Something broke saving your details. Please use the Contact page to email us.", "ai");
    return;
  }

  addBubble("Typing...", "ai");
  const typingRow = chatLog.lastChild;

  const result = await askAI(message);

  if (typingRow) typingRow.remove();

  if (!result.ok) {
    addBubble(`Error: ${result.error}`, "ai");
    return;
  }

  addBubble(result.reply || "No response returned.", "ai");

  history.push({ role: "user", content: message });
  history.push({ role: "assistant", content: result.reply });
});

