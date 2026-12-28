export const message = (e: unknown) =>
  e instanceof Error && !/[a-z]{8}/i.test(e.message.replace(/DeepSeek|Embedding/gi, ''))
    ? e.message
    : '无法读取内容，请检查文件格式或重试。'
