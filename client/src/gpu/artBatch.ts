/** A partial download still owns each image it decoded. Wait for late arrivals before letting a retry begin. */
export async function artBatch<T extends readonly Promise<unknown>[]>(jobs: [...T]) {
  try {
    return await Promise.all(jobs);
  } catch (error) {
    for (const job of await Promise.allSettled(jobs)) {
      if (job.status !== 'fulfilled') continue;
      const image: unknown = job.value;
      if (image && typeof image === 'object' && 'close' in image && typeof image.close === 'function') image.close();
    }
    throw error;
  }
}
