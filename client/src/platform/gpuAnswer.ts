/** How long the browser has to answer each ask for the GPU, milliseconds. A GPU or driver that hangs never answers,
 *  which would leave the page blank; past this it is refused as a graphics card the browser cannot use. Long enough
 *  that a slow machine starting its GPU cold is not refused, short enough that no player waits long on a blank page. */
export const GPU_ANSWER_MS = 10_000;

/** What `asked` answers, or `late` thrown once `GPU_ANSWER_MS` pass with no answer. */
export async function inTime<T>(asked: Promise<T>, late: Error): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const lateAnswer = new Promise<never>((_answer, refuse) => {
    timer = setTimeout(() => refuse(late), GPU_ANSWER_MS);
  });
  try {
    return await Promise.race([asked, lateAnswer]);
  } finally {
    clearTimeout(timer);
  }
}
