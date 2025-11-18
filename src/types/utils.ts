interface DiffResult {
  type: 'added' | 'removed' | 'changed' | 'unchanged';
  path: string;
  oldValue?: any;
  newValue?: any;
}

interface DiffOutput {
  [key: string]: DiffResult | DiffOutput;
}

export function deepDiff(oldObj: any, newObj: any, path = ''): DiffOutput | DiffResult | undefined {
  // Handle identical references
  if (oldObj === newObj) {
    return undefined;
  }

  // Handle null/undefined cases
  if (oldObj == null && newObj == null) {
    return undefined;
  }
  
  if (oldObj == null) {
    return {
      type: 'added',
      path,
      newValue: newObj
    };
  }
  
  if (newObj == null) {
    return {
      type: 'removed',
      path,
      oldValue: oldObj
    };
  }

  // Handle primitive values or different types
  if (typeof oldObj !== 'object' || typeof newObj !== 'object' || 
      oldObj.constructor !== newObj.constructor) {
    return {
      type: 'changed',
      path,
      oldValue: oldObj,
      newValue: newObj
    };
  }

  // Handle arrays
  if (Array.isArray(oldObj) && Array.isArray(newObj)) {
    const diff: DiffOutput = {};
    const maxLength = Math.max(oldObj.length, newObj.length);
    
    for (let i = 0; i < maxLength; i++) {
      const fullPath = path ? `${path}[${i}]` : `[${i}]`;
      const subDiff = deepDiff(
        i < oldObj.length ? oldObj[i] : undefined,
        i < newObj.length ? newObj[i] : undefined,
        fullPath
      );
      
      if (subDiff !== undefined) {
        diff[i] = subDiff;
      }
    }
    
    return Object.keys(diff).length > 0 ? diff : undefined;
  }

  // Handle objects
  const diff: DiffOutput = {};
  const allKeys = new Set([...Object.keys(oldObj), ...Object.keys(newObj)]);
  
  for (const key of allKeys) {
    const fullPath = path ? `${path}.${key}` : key;
    const subDiff = deepDiff(oldObj[key], newObj[key], fullPath);
    
    if (subDiff !== undefined) {
      diff[key] = subDiff;
    }
  }
  
  return Object.keys(diff).length > 0 ? diff : undefined;
}

// Alternative simpler version that just returns changed values
function deepDiffSimple(oldObj: any, newObj: any): any {
  if (oldObj === newObj) return undefined;
  
  if (oldObj == null || newObj == null || 
      typeof oldObj !== 'object' || typeof newObj !== 'object' ||
      oldObj.constructor !== newObj.constructor) {
    return newObj;
  }
  
  if (Array.isArray(oldObj) && Array.isArray(newObj)) {
    const diff: any[] = [];
    const maxLength = Math.max(oldObj.length, newObj.length);
    
    for (let i = 0; i < maxLength; i++) {
      const itemDiff = deepDiffSimple(oldObj[i], newObj[i]);
      if (itemDiff !== undefined) {
        diff[i] = itemDiff;
      }
    }
    
    return diff.some(item => item !== undefined) ? diff : undefined;
  }
  
  const diff: any = {};
  const allKeys = new Set([...Object.keys(oldObj), ...Object.keys(newObj)]);
  
  for (const key of allKeys) {
    const subDiff = deepDiffSimple(oldObj[key], newObj[key]);
    if (subDiff !== undefined) {
      diff[key] = subDiff;
    }
  }
  
  return Object.keys(diff).length > 0 ? diff : undefined;
}

// Example usage:
// const oldData = {
//   name: 'John',
//   age: 30,
//   hobbies: ['reading', 'gaming'],
//   address: {
//     city: 'New York',
//     zip: 10001
//   }
// };

// const newData = {
//   name: 'John',
//   age: 31,
//   hobbies: ['reading', 'gaming', 'cooking'],
//   address: {
//     city: 'Boston',
//     zip: 10001
//   }
// };

// console.log('Detailed diff:', deepDiff(oldData, newData));
// console.log('Simple diff:', deepDiffSimple(oldData, newData));