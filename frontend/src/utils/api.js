export const apiFetch = async (url, options = {}) => {
  const defaultOptions = {
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
    },
  };

  // Only add body stringification if it's an object and not FormData
  if (options.body && typeof options.body === 'object' && !(options.body instanceof FormData)) {
    options.body = JSON.stringify(options.body);
  }

  const finalOptions = { ...defaultOptions, ...options };
  
  // Merge headers if explicitly provided
  if (options.headers) {
    finalOptions.headers = { ...defaultOptions.headers, ...options.headers };
  }

  const response = await fetch(url, finalOptions);

  let data;
  try {
    // some responses (like 204 No Content) might not have JSON
    data = await response.json();
  } catch (err) {
    data = null;
  }

  if (!response.ok) {
    throw {
      status: response.status,
      message: data?.error || data?.message || 'An error occurred',
      data
    };
  }

  return data;
};
