// 別的頁面要打開「問草頭娃娃」（例如首頁的「找不到想上的課？」）：送一個事件，VoiceAgent 收到就打開
export const ASK_EVENT = 'leling:ask'
export const openAsk = () => { window.dispatchEvent(new Event(ASK_EVENT)) }
