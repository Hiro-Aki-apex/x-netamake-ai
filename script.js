const GEMINI_MODEL = 'gemini-3.5-flash-lite';
const X_CHAR_LIMIT = 140; // 無料アカウントの上限（全角換算）

document.addEventListener('DOMContentLoaded', () => {
    const apiKeyInput = document.getElementById('api-key');
    const saveKeyBtn = document.getElementById('save-key-btn');
    const deleteKeyBtn = document.getElementById('delete-key-btn');
    const keyStatus = document.getElementById('key-status');
    const userInput = document.getElementById('user-input');
    const generateBtn = document.getElementById('generate-btn');
    const loadingEl = document.getElementById('loading');
    const resultsGrid = document.getElementById('results');

    // 1. Storage handling for API Key
    const savedKey = localStorage.getItem('gemini_api_key');
    if (savedKey) {
        apiKeyInput.value = savedKey;
        keyStatus.textContent = '✅ 保存済み';
        keyStatus.style.color = 'var(--success-color)';
        deleteKeyBtn.classList.remove('hidden');
    }

    saveKeyBtn.addEventListener('click', () => {
        const key = apiKeyInput.value.trim();
        if (key) {
            localStorage.setItem('gemini_api_key', key);
            keyStatus.textContent = '✅ 保存しました';
            keyStatus.style.color = 'var(--success-color)';
            deleteKeyBtn.classList.remove('hidden');
        } else {
            deleteKey();
        }
    });

    deleteKeyBtn.addEventListener('click', deleteKey);

    function deleteKey() {
        localStorage.removeItem('gemini_api_key');
        apiKeyInput.value = '';
        keyStatus.textContent = '🗑 削除しました';
        keyStatus.style.color = 'var(--text-secondary)';
        deleteKeyBtn.classList.add('hidden');
    }

    // 2. Generate Posts Trigger
    generateBtn.addEventListener('click', async () => {
        const text = userInput.value.trim();
        // 保存していなくても、入力欄のキーをその場限りで使える
        const apiKey = apiKeyInput.value.trim();

        if (!apiKey) {
            alert('Gemini APIキーを入力してください！');
            apiKeyInput.focus();
            return;
        }

        if (!text) {
            alert('「今日あったこと」や「感じたこと」を入力してください。');
            userInput.focus();
            return;
        }

        // Setup UI for loading
        generateBtn.disabled = true;
        generateBtn.innerHTML = '生成中...';
        resultsGrid.innerHTML = '';
        loadingEl.classList.remove('hidden');

        try {
            const posts = await generatePosts(apiKey, text);
            displayResults(posts);
        } catch (error) {
            console.error(error);
            resultsGrid.innerHTML = `<div class="text-error">エラーが発生しました: <br> ${escapeHtml(error.message)}</div>`;
        } finally {
            generateBtn.disabled = false;
            generateBtn.innerHTML = 'ネタを生成する ✨';
            loadingEl.classList.add('hidden');
        }
    });

    async function generatePosts(apiKey, input) {
        const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`;

        const prompt = `あなたは優秀なSNSマーケターです。
ユーザーが入力した「今日あったこと」や「感じたこと」をもとに、
X（Twitter）投稿のネタと文章を作成してください。

# 目的
・フォロワーが増える
・共感される
・発信を継続できる

# 出力ルール
① 投稿ネタを必ず3つ出す
② 各ネタに対してX投稿文を作る（100〜130文字、絶対に140文字を超えない）
③ 難しい言葉は使わず、自然な口語にする（完璧さより人間味、迷いや未完成さ適度に含める）
④ 体験ベース・気づき・学びを含める
⑤ 1投稿につき1つの主張に絞る
⑥ 入力にない出来事・時間帯・物・予定・結果を作らない（例：入力にないのに「朝から」「明日から」と書かない）
⑦ 情報が少ないときは、事実を足さず、気持ちや気づき、読者への問いかけでふくらませる

# 投稿の型（入力に無理なく合うものだけ使う。例文の言い回しはそのまま使わず、自然に言い換える）
・気づき型：「〜だと思っていたけど、実は〜だった」
・宣言型：「〜することにした」
・過程共有型：「まだ途中だけど〜している」
・学び型：「やってみてわかったのは〜」

# 入力
${input}

# 出力形式 (JSONのみ)
必ず以下のJSONフォーマットのみを出力してください。マークダウンブロック(\`\`\`json など)や余計なテキストは不要です。
[
  {
    "type": "パターンの型（例：気づき型）",
    "summary": "ネタの概要",
    "content": "投稿文"
  },
  ...
]`;

        const response = await fetch(endpoint, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'x-goog-api-key': apiKey
            },
            body: JSON.stringify({
                contents: [{
                    parts: [{ text: prompt }]
                }],
                generationConfig: {
                    responseMimeType: "application/json"
                }
            })
        });

        if (!response.ok) {
            const err = await response.json().catch(() => ({}));
            let errorMessage = err.error?.message || 'APIの呼び出しに失敗しました。キーが間違っている可能性があります。';
            
            if (errorMessage.toLowerCase().includes('high demand') || errorMessage.toLowerCase().includes('overloaded') || response.status === 503) {
                errorMessage = 'ただいまAIが大変混雑中です。少し時間をおいて再度お試しください🙏';
            } else if (errorMessage.toLowerCase().includes('api key')) {
                errorMessage = 'APIキーが無効、または間違っています。ご確認をお願いします。';
            }
            
            throw new Error(errorMessage);
        }

        const data = await response.json();
        const parts = data.candidates?.[0]?.content?.parts ?? [];
        const responseText = parts.filter(p => !p.thought).map(p => p.text ?? '').join('');

        if (!responseText) {
            throw new Error('AIから回答が返ってきませんでした。安全フィルターなどの影響かもしれません。内容や表現を少し変えてお試しください。');
        }

        try {
            const posts = JSON.parse(responseText);
            if (!Array.isArray(posts) || posts.length === 0) throw new Error('unexpected format');
            return posts;
        } catch (e) {
            throw new Error('AIからのレスポンスを正しく解析できませんでした。生成内容がフォーマットと異なっています。');
        }
    }

    function displayResults(posts) {
        resultsGrid.innerHTML = '';
        posts.forEach((post, index) => {
            const count = countXChars(post.content);
            const card = document.createElement('div');
            card.className = 'result-card';
            card.style.animationDelay = `${index * 0.15}s`;

            card.innerHTML = `
                <h3>ネタ ${index + 1} <span class="badge">${escapeHtml(post.type)}</span></h3>
                <div class="result-summary">💡 ${escapeHtml(post.summary)}</div>
                <div class="result-text" id="post-${index}">${escapeHtml(post.content)}</div>
                <div class="char-count${count > X_CHAR_LIMIT ? ' over' : ''}">${count} / ${X_CHAR_LIMIT}文字${count > X_CHAR_LIMIT ? '（上限オーバー）' : ''}</div>
                <div class="card-actions">
                <button class="copy-btn" data-target="post-${index}">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg>
                    コピーする
                </button>
                <a class="post-btn" href="${escapeHtml(buildPostUrl(post.content))}" target="_blank" rel="noopener noreferrer">Xで投稿</a>
                </div>
            `;

            resultsGrid.appendChild(card);
        });

        // Copy events
        document.querySelectorAll('.copy-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const targetId = e.currentTarget.getAttribute('data-target');
                const text = document.getElementById(targetId).textContent;

                navigator.clipboard.writeText(text).then(() => {
                    const originalHTML = btn.innerHTML;
                    btn.classList.add('copied');
                    btn.innerHTML = '✅ コピー完了！';
                    setTimeout(() => {
                        btn.classList.remove('copied');
                        btn.innerHTML = originalHTML;
                    }, 2000);
                }).catch(err => {
                    console.error('Copy failed', err);
                    alert('コピーに失敗しました。');
                });
            });
        });
    }

    // Xの投稿画面を、文章を入れた状態で開くURL（投稿の確定はX側で行う）
    function buildPostUrl(text) {
        return `https://x.com/intent/post?text=${encodeURIComponent(String(text ?? ''))}`;
    }

    // Xの数え方に合わせ、全角を1文字・半角英数などを0.5文字として数える（URLの短縮は考慮しない）
    function countXChars(text) {
        const segments = new Intl.Segmenter('ja', { granularity: 'grapheme' }).segment(String(text ?? '').normalize('NFC'));
        let weight = 0;
        for (const { segment } of segments) {
            const isHalf = [...segment].length === 1 && /^[\u0000-\u10FF\u2000-\u200D\u2010-\u201F\u2032-\u2037]$/.test(segment);
            weight += isHalf ? 1 : 2;
        }
        return Math.ceil(weight / 2);
    }

    function escapeHtml(unsafe) {
        if (!unsafe) return '';
        return String(unsafe)
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;")
            .replace(/'/g, "&#039;");
    }
});
