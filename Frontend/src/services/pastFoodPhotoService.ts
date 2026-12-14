import { supabase } from './supabaseClient';
import { uploadMealImage } from './mealImageUpload';

export interface SavePastFoodPhotoResult {
  photoUrl: string;
  photoPath: string;
}

/**
 * Uploads a photo via mealImageUpload.ts and saves its public URL onto a past meal log.
 */
export async function savePhotoToPastFoodLog(params: {
  logId: string;
  file: File;
  previousPhotoPath?: string | null;
  tableName?: 'meals' | 'food_logs';
}): Promise<SavePastFoodPhotoResult> {
  const {
    logId,
    file,
    previousPhotoPath,
    tableName = 'meals',
  } = params;

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    throw new Error('You must be signed in to save a food log photo.');
  }

  const { publicUrl, path } = await uploadMealImage(file, user.id);

  const { error: updateError } = await supabase
    .from(tableName)
    .update({
      photo_url: publicUrl,
      photo_path: path,
    })
    .eq('id', logId)
    .eq('user_id', user.id);

  if (updateError) {
    throw new Error(`Failed to attach photo to past food log: ${updateError.message}`);
  }

  if (previousPhotoPath && previousPhotoPath !== path) {
    await supabase.storage.from('meals-snap').remove([previousPhotoPath]);
  }

  return {
    photoUrl: publicUrl,
    photoPath: path,
  };
}