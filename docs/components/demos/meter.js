const storage = document.getElementById('storage');

// Properties, not attributes: an object and a function.
storage.formatOptions = { style: 'unit', unit: 'gigabyte' };
storage.getValueText = (_value, { formatted }) => `${formatted} of 5 GB`;
