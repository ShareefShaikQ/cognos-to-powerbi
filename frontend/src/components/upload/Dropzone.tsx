import { useCallback, useRef, useState, type DragEvent } from 'react';
import { Box, Typography, Button, Stack } from '@mui/material';
import UploadFileRoundedIcon from '@mui/icons-material/UploadFileRounded';
import DescriptionRoundedIcon from '@mui/icons-material/DescriptionRounded';

interface DropzoneProps {
  file: File | null;
  onFileSelected: (file: File) => void;
  disabled?: boolean;
}

const ACCEPTED_EXTENSION = '.xml';

export function Dropzone({ file, onFileSelected, disabled }: DropzoneProps) {
  const [isDragActive, setDragActive] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const validateAndSelect = useCallback(
    (candidate: File) => {
      if (!candidate.name.toLowerCase().endsWith(ACCEPTED_EXTENSION)) {
        setValidationError('Only Cognos .xml report exports are supported.');
        return;
      }
      setValidationError(null);
      onFileSelected(candidate);
    },
    [onFileSelected]
  );

  const handleDrop = useCallback(
    (event: DragEvent<HTMLDivElement>) => {
      event.preventDefault();
      setDragActive(false);
      if (disabled) return;
      const dropped = event.dataTransfer.files?.[0];
      if (dropped) validateAndSelect(dropped);
    },
    [disabled, validateAndSelect]
  );

  return (
    <Box>
      <Box
        onDragOver={(e) => {
          e.preventDefault();
          if (!disabled) setDragActive(true);
        }}
        onDragLeave={() => setDragActive(false)}
        onDrop={handleDrop}
        onClick={() => !disabled && inputRef.current?.click()}
        sx={{
          border: '2px dashed',
          borderColor: isDragActive ? 'primary.main' : 'divider',
          borderRadius: 3,
          py: 7,
          px: 3,
          textAlign: 'center',
          cursor: disabled ? 'not-allowed' : 'pointer',
          bgcolor: isDragActive ? 'primary.main' : 'background.paper',
          color: isDragActive ? 'primary.contrastText' : 'text.primary',
          transition: 'all 120ms ease',
          opacity: disabled ? 0.6 : 1,
        }}
      >
        <input
          ref={inputRef}
          type="file"
          accept={ACCEPTED_EXTENSION}
          hidden
          disabled={disabled}
          onChange={(e) => {
            const selected = e.target.files?.[0];
            if (selected) validateAndSelect(selected);
            e.target.value = '';
          }}
        />
        <Stack spacing={1.5} sx={{ alignItems: 'center' }}>
          {file ? <DescriptionRoundedIcon fontSize="large" /> : <UploadFileRoundedIcon fontSize="large" />}
          {file ? (
            <>
              <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
                {file.name}
              </Typography>
              <Typography variant="body2" color={isDragActive ? 'inherit' : 'text.secondary'}>
                {(file.size / 1024).toFixed(1)} KB · click or drop to replace
              </Typography>
            </>
          ) : (
            <>
              <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
                Drag & drop a Cognos XML export
              </Typography>
              <Typography variant="body2" color={isDragActive ? 'inherit' : 'text.secondary'}>
                or click to browse your files
              </Typography>
              <Button component="span" variant="outlined" size="small" sx={{ mt: 1, pointerEvents: 'none' }}>
                Browse XML
              </Button>
            </>
          )}
        </Stack>
      </Box>
      {validationError && (
        <Typography variant="body2" color="error" sx={{ mt: 1 }}>
          {validationError}
        </Typography>
      )}
    </Box>
  );
}
