import React, { useState } from 'react';
import { View, Pressable, Image } from 'react-native-web';
import { supabase } from '../services/supabaseClient';
import { useMealImageUpload } from '../services/mealImageUpload';
import { Txt, Btn, c } from '../ui';

interface PastFoodLogPhotoSaverProps {
  logId: string;
  foodName: string;
  loggedAt?: string;
  existingPhotoUrl?: string | null;
  tableName?: 'meals' | 'food_logs';
  onPhotoSaved: (updated: {
    logId: string;
    photoUrl: string;
  }) => void;
}

export const PastFoodLogPhotoSaver: React.FC<PastFoodLogPhotoSaverProps> = ({
  logId,
  foodName,
  loggedAt,
  existingPhotoUrl,
  tableName = 'meals',
  onPhotoSaved,
}) => {
  const { pickAndUpload, isUploading, uploadError } = useMealImageUpload();
  const [photoUrl, setPhotoUrl] = useState<string | null>(existingPhotoUrl ?? null);
  const [savingDb, setSavingDb] = useState(false);
  const [dbError, setDbError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);

  const handlePickAndSave = () => {
    setDbError(null);
    setSavedNotice(false);

    pickAndUpload(async (uploadedUrl) => {
      setSavingDb(true);
      try {
        const {
          data: { user },
          error: authError,
        } = await supabase.auth.getUser();

        if (authError || !user) {
          throw new Error('You must be signed in to save a food log photo.');
        }

        const { error: updateError } = await supabase
          .from(tableName)
          .update({ photo_url: uploadedUrl })
          .eq('id', logId)
          .eq('user_id', user.id);

        if (updateError) {
          throw new Error(updateError.message);
        }

        setPhotoUrl(uploadedUrl);
        setSavedNotice(true);
        onPhotoSaved({ logId, photoUrl: uploadedUrl });
      } catch (err: any) {
        setDbError(err?.message ?? 'Failed to save photo to meal log.');
      } finally {
        setSavingDb(false);
      }
    });
  };

  const busy = isUploading || savingDb;
  const errorMessage = uploadError || dbError;

  return (
    <View
      style={{
        borderWidth: 1,
        borderColor: c.line ?? '#e5e7eb',
        borderRadius: 12,
        padding: 12,
        backgroundColor: c.card ?? '#ffffff',
        gap: 10,
        marginTop: 8,
      }}
    >
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 8,
        }}
      >
        <View style={{ flex: 1 }}>
          <Txt s={14} w="700">
            {foodName}
          </Txt>
          {loggedAt ? (
            <Txt s={12} color={c.mute ?? '#6b7280'}>
              Logged: {loggedAt}
            </Txt>
          ) : null}
        </View>

        <Btn onPress={handlePickAndSave} disabled={busy}>
          <Txt s={12} w="700">
            {isUploading
              ? 'Uploading...'
              : savingDb
              ? 'Saving...'
              : photoUrl
              ? 'Change Photo'
              : 'Add Photo'}
          </Txt>
        </Btn>
      </View>

      {photoUrl ? (
        <Image
          source={{ uri: photoUrl }}
          style={{
            width: '100%',
            height: 170,
            borderRadius: 8,
            resizeMode: 'cover',
          }}
        />
      ) : (
        <Pressable
          onPress={handlePickAndSave}
          disabled={busy}
          style={{
            height: 120,
            borderRadius: 8,
            borderWidth: 1,
            borderStyle: 'dashed',
            borderColor: c.line ?? '#d1d5db',
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: c.bg ?? '#f9fafb',
          }}
        >
          <Txt s={12} color={c.mute ?? '#6b7280'}>
            No photo saved for this past food log yet — tap to add
          </Txt>
        </Pressable>
      )}

      {savedNotice ? (
        <Txt s={12} color="#047857">
          Photo saved to past food log.
        </Txt>
      ) : null}

      {errorMessage ? (
        <Txt s={12} color="#dc2626">
          {errorMessage}
        </Txt>
      ) : null}
    </View>
  );
};