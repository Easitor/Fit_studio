'use strict';

// Provider contract: propose({ instructions, context, messages }) -> { reply, changes }
class OpenAIProvider {
  constructor({ apiKey, baseUrl, model }) {
    this.apiKey = apiKey;
    this.url = baseUrl + '/chat/completions';
    this.model = model;
  }

  async propose({ instructions, context, messages }) {
    const response = await fetch(this.url, {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(28000),
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + this.apiKey },
      body: JSON.stringify({
        model: this.model, response_format: { type: 'json_object' }, max_completion_tokens: 4000,
        messages: [
          { role: 'system', content: instructions },
          { role: 'user', content: '此处是当前计划数据：' + JSON.stringify(context) },
          ...messages.map(({ role, content }) => ({ role, content }))
        ]
      })
    });
    if (!response.ok) throw new Error('Provider unavailable');
    const body = await response.json();
    const content = body?.choices?.[0]?.message?.content;
    if (typeof content !== 'string' || !content.trim()) throw new Error('Provider returned no message content');
    return JSON.parse(content);
  }
}

module.exports = { OpenAIProvider };
