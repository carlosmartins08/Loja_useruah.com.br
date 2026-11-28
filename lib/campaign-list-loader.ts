interface CampaignListLoaderDependencies<T> {
  getCampaigns(): Promise<T[]>;
  onCampaigns(campaigns: T[]): void;
  onCurrentRequestError(): void;
}

/** Applies only the result or error from the newest campaign-list request. */
export function createLatestCampaignListLoader<T>(dependencies: CampaignListLoaderDependencies<T>) {
  let generation = 0;

  return async () => {
    const requestGeneration = ++generation;
    try {
      const campaigns = await dependencies.getCampaigns();
      if (requestGeneration !== generation) return false;
      dependencies.onCampaigns(campaigns);
      return true;
    } catch (error) {
      if (requestGeneration !== generation) return false;
      dependencies.onCurrentRequestError();
      throw error;
    }
  };
}
