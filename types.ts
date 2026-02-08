
export interface MetadataResult {
  title: string;
  description: string;
  keywords: string;
}

export type AssetType = 'image' | 'video' | 'vector';

export interface AssetFile {
  id: string;
  file: File;
  preview: string;
  type: AssetType;
  status: 'pending' | 'processing' | 'done' | 'error';
  metadata?: MetadataResult;
  error?: string;
}
