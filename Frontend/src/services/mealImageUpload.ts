import { useState, useEffect, useCallback, useRef } from 'react';
import { supabase } from './supabaseClient';

const MEAL_PHOTO_BUCKET = 'meal_photos';

function getExtensionFromFile(file: File): string {
  const namePart = file.name.split('.').pop()?.toLowerCase();
  if (namePart && /^[a-z0-9]+$/.test(namePart)) {
    return namePart === 'jpeg' ? 'jpg' : namePart;
  }

  const mimeMap: Record<string, string> = {
    'image/jpeg': 'jpg',
    'image/jpg': 'jpg',
    'image/png': 'png',
    'image/webp': 'webp',
    'image/gif': 'gif',
    'image/heic': 'heic',
    'image/heif': 'heif',
  };

  return mimeMap[file.type.toLowerCase()] || 'jpg';
}

export async function uploadMealImage(
  file: File,
  userId?: string
): Promise<{ publicUrl: string; path: string }> {
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  const resolvedUserId = userId || user?.id;

  if (authError || !resolvedUserId) {
    throw new Error('You must be signed in to upload a meal photo.');
  }

  const ext = getExtensionFromFile(file);
  const uniqueSuffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const filePath = `${resolvedUserId}/${uniqueSuffix}.${ext}`;

  const { error: uploadError } = await supabase.storage
    .from(MEAL_PHOTO_BUCKET)
    .upload(filePath, file, {
      cacheControl: '3600',
      contentType: file.type || `image/${ext === 'jpg' ? 'jpeg' : ext}`,
      upsert: false,
    });

  if (uploadError) {
    throw new Error(`Upload failed: ${uploadError.message}`);
  }

  const { data } = supabase.storage
    .from(MEAL_PHOTO_BUCKET)
    .getPublicUrl(filePath);

  if (!data?.publicUrl) {
    throw new Error('Failed to retrieve public URL for uploaded meal photo.');
  }

  return {
    publicUrl: data.publicUrl,
    path: filePath,
  };
}

export function useMealImageUpload() {
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [imagePath, setImagePath] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const callbackRef = useRef<((url: string, path: string) => void) | null>(null);

  useEffect(() => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.style.display = 'none';

    const handleChange = async (event: Event) => {
      const target = event.target as HTMLInputElement;
      const selectedFile = target.files?.[0];
      target.value = '';

      if (!selectedFile) return;

      setIsUploading(true);
      setUploadError(null);

      try {
        const result = await uploadMealImage(selectedFile);
        setImageUrl(result.publicUrl);
        setImagePath(result.path);
        callbackRef.current?.(result.publicUrl, result.path);
      } catch (err: any) {
        setUploadError(err?.message ?? 'Image upload failed.');
      } finally {
        setIsUploading(false);
      }
    };

    input.addEventListener('change', handleChange);
    document.body.appendChild(input);
    fileInputRef.current = input;

    return () => {
      input.removeEventListener('change', handleChange);
      if (input.parentNode) {
        input.parentNode.removeChild(input);
      }
      fileInputRef.current = null;
    };
  }, []);

  const pickAndUpload = useCallback(
    (onUploaded?: (url: string, path: string) => void) => {
      setUploadError(null);
      callbackRef.current = onUploaded ?? null;
      fileInputRef.current?.click();
    },
    []
  );

  const resetUpload = useCallback(() => {
    setImageUrl(null);
    setImagePath(null);
    setUploadError(null);
  }, []);

  return {
    pickAndUpload,
    uploadMealImage,
    imageUrl,
    imagePath,
    isUploading,
    uploadError,
    resetUpload,
  };
}