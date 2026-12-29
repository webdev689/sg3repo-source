function canClose(value: unknown): value is Pick<ImageBitmap, 'close'> {
  return typeof value === 'object' && value !== null && 'close' in value && typeof value.close === 'function';
}

/** A partial download still owns each image it decoded. Wait for late arrivals before letting a retry begin. */
export async function artBatch<T extends readonly Promise<unknown>[]>(jobs: [...T]) {
  try {
    return await Promise.all(jobs);
  } catch (error) {
    for (const job of await Promise.allSettled(jobs)) {
      if (job.status === 'fulfilled' && canClose(job.value)) job.value.close();
    }
    throw error;
  }
}
