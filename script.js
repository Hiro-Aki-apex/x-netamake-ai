document.addEventListener('DOMContentLoaded', () => {
    const apiKeyInput = document.getElementById('api-key');
    const saveKeyBtn = document.getElementById('save-key-btn');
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
    }

    saveKeyBtn.addEventListener('click', () => {
        const key = apiKeyInput.value.trim();
        if (key) {
            localStorage.setItem('gemini_api_key', key);
            keyStatus.textContent = '✅ 保存しました';
            keyStatus.style.color = 'var(--success-color)';
            setTimeout(() => { keyStatus.textContent = '✅ 保存済み'; }, 2000);
        } else {
            localStorage.removeItem('gemini_api_key');
            keyStatus.textContent = '🗑 クリアしました';
            keyStatus.style.color = 'var(--text-secondary)';
        }
    });

    // 2. Generate Posts Trigger
    generateBtn.addEventListener('click', async () => {
        const text = userInput.value.trim();
        const apiKey = localStorage.getItem('gemini_api_key');

        if (!apiKey) {
            alert('Gemini APIキーを入力して保存してください！');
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
            resultsGrid.innerHTML = `<div class="text-error">エラーが発生しました: <br> ${error.message}</div>`;
        } finally {
            generateBtn.disabled = false;
            generateBtn.innerHTML = 'ネタを生成する ✨';
            loadingEl.classList.add('hidden');
        }
    });

    async function generatePosts(apiKey, input) {
        // Using correct Gemini API endpoint 
        const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`;

        const prompt = `あなたは優秀なSNSマーケターです。
ユーザーが入力した「今日あったこと」や「感じたこと」をもとに、
X（Twitter）投稿のネタと文章を作成してください。

# 目的
・フォロワーが増える
・共感される
・発信を継続できる

# 出力ルール
① 投稿ネタを必ず3つ出す
② 各ネタに対してX投稿文を作る（100〜180文字程度）
③ 難しい言葉は使わず、自然な口語にする（完璧さより人間味、迷いや未完成さ適度に含める）
④ 体験ベース・気づき・学びを含める
⑤ 1投稿につき1つの主張に絞る

# 投稿の型（以下のいずれかを活用）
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
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                contents: [{
                    parts: [{ text: prompt }]
                }],
                generationConfig: {
                    temperature: 0.7,
                    responseMimeType: "application/json"
                }
            })
        });

        if (!response.ok) {
            const err = await response.json();
            let errorMessage = err.error?.message || 'APIの呼び出しに失敗しました。キーが間違っている可能性があります。';
            
            if (errorMessage.toLowerCase().includes('high demand') || errorMessage.toLowerCase().includes('overloaded') || response.status === 503) {
                errorMessage = 'ただいまAIが大変混雑中です。少し時間をおいて再度お試しください🙏';
            } else if (errorMessage.toLowerCase().includes('api key')) {
                errorMessage = 'APIキーが無効、または間違っています。ご確認をお願いします。';
            }
            
            throw new Error(errorMessage);
        }

        const data = await response.json();
        const responseText = data.candidates[0].content.parts[0].text;

        try {
            return JSON.parse(responseText);
        } catch (e) {
            throw new Error('AIからのレスポンスを正しく解析できませんでした。生成内容がフォーマットと異なっています。');
        }
    }

    function displayResults(posts) {
        resultsGrid.innerHTML = '';
        posts.forEach((post, index) => {
            const card = document.createElement('div');
            card.className = 'result-card';
            card.style.animationDelay = `${index * 0.15}s`;

            card.innerHTML = `
                <h3>ネタ ${index + 1} <span class="badge">${escapeHtml(post.type)}</span></h3>
                <div class="result-summary">💡 ${escapeHtml(post.summary)}</div>
                <div class="result-text" id="post-${index}">${escapeHtml(post.content)}</div>
                <button class="copy-btn" data-target="post-${index}">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="margin-top:-2px"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg>
                    コピーする
                </button>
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

    function escapeHtml(unsafe) {
        if (!unsafe) return '';
        return unsafe
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;")
            .replace(/'/g, "&#039;");
    }
});
