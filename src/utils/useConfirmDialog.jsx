import React, { useCallback, useEffect, useRef, useState } from 'react';
import ConfirmDialog from '../components/common/ConfirmDialog';

export function useConfirmDialog() {
  const [options, setOptions] = useState(null);
  const resolveRef = useRef(null);

  useEffect(() => () => {
    resolveRef.current?.(false);
    resolveRef.current = null;
  }, []);

  const confirm = useCallback((nextOptions) => new Promise((resolve) => {
    resolveRef.current?.(false);
    resolveRef.current = resolve;
    setOptions(nextOptions || {});
  }), []);

  const settle = useCallback((accepted) => {
    const resolve = resolveRef.current;
    resolveRef.current = null;
    setOptions(null);
    resolve?.(accepted);
  }, []);

  const dialog = (
    <ConfirmDialog
      isOpen={Boolean(options)}
      {...options}
      onConfirm={() => settle(true)}
      onCancel={() => settle(false)}
    />
  );

  return { confirm, dialog };
}
