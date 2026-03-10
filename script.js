const API_URL = 'http://localhost:5000';

// Initialize on page load
document.addEventListener('DOMContentLoaded', () => {
    checkHealth();
    setInterval(checkHealth, 5000); // Check health every 5 seconds
});

// Helper function to display results
function displayResult(elementId, data, isError = false) {
    const element = document.getElementById(elementId);
    const statusClass = isError ? 'error' : 'success';
    const message = isError ? '❌ Error' : '✅ Success';
    
    let html = `<p class="${statusClass}">${message}</p>`;
    
    if (typeof data === 'object') {
        html += `<pre>${JSON.stringify(data, null, 2)}</pre>`;
    } else {
        html += `<pre>${data}</pre>`;
    }
    
    element.innerHTML = html;
}

// Helper function for API calls
async function apiCall(endpoint, method = 'GET', body = null) {
    try {
        const options = {
            method,
            headers: {
                'Content-Type': 'application/json',
            }
        };
        
        if (body) {
            options.body = JSON.stringify(body);
        }
        
        const response = await fetch(`${API_URL}${endpoint}`, options);
        const data = await response.json();
        
        return { success: response.ok, data, status: response.status };
    } catch (error) {
        return { success: false, data: { error: error.message }, status: 0 };
    }
}

// Check server health and connection status
async function checkHealth() {
    try {
        const response = await fetch(`${API_URL}/health`);
        const data = await response.json();
        
        // Update server status
        updateStatusDot('server-status', true);
        document.getElementById('server-text').textContent = 'Online';
        
        // Update Redis status
        const redisOnline = data.redis && data.redis.includes('Connected');
        updateStatusDot('redis-status', redisOnline);
        document.getElementById('redis-text').textContent = data.redis || 'Unknown';
        
        // Update MongoDB status
        const mongoOnline = data.mongodb && data.mongodb.includes('Connected');
        updateStatusDot('mongo-status', mongoOnline);
        document.getElementById('mongo-text').textContent = data.mongodb || 'Unknown';
        
    } catch (error) {
        updateStatusDot('server-status', false);
        document.getElementById('server-text').textContent = 'Offline';
    }
}

// Update status indicator dots
function updateStatusDot(elementId, isOnline) {
    const dot = document.getElementById(elementId);
    if (isOnline) {
        dot.classList.add('online');
        dot.classList.remove('offline');
    } else {
        dot.classList.add('offline');
        dot.classList.remove('online');
    }
}

// ==================== USER MANAGEMENT ====================

async function createUser() {
    const name = document.getElementById('userName').value;
    const email = document.getElementById('userEmail').value;
    
    if (!name || !email) {
        displayResult('users-result', 'Please fill in all fields', true);
        return;
    }
    
    const result = await apiCall('/users', 'POST', { name, email });
    
    if (result.success) {
        document.getElementById('userName').value = '';
        document.getElementById('userEmail').value = '';
        displayResult('users-result', result.data);
    } else {
        displayResult('users-result', result.data, true);
    }
}

async function getUsers() {
    const result = await apiCall('/users', 'GET');
    
    if (result.success) {
        displayResult('users-result', result.data);
    } else {
        displayResult('users-result', result.data, true);
    }
}

// ==================== CACHE MANAGEMENT ====================

async function storeCache() {
    const key = document.getElementById('cacheKey').value;
    const value = document.getElementById('cacheValue').value;
    const ttl = document.getElementById('cacheTTL').value;
    
    if (!key || !value) {
        displayResult('cache-result', 'Please fill in all fields', true);
        return;
    }
    
    try {
        const parsedValue = JSON.parse(value);
        const result = await apiCall('/cache', 'POST', {
            key,
            value: parsedValue,
            ttl: parseInt(ttl) || 3600
        });
        
        if (result.success) {
            document.getElementById('cacheKey').value = '';
            document.getElementById('cacheValue').value = '';
            displayResult('cache-result', result.data);
        } else {
            displayResult('cache-result', result.data, true);
        }
    } catch (error) {
        displayResult('cache-result', { error: 'Invalid JSON format' }, true);
    }
}

async function retrieveCache() {
    const key = document.getElementById('retrieveKey').value;
    
    if (!key) {
        displayResult('cache-result', 'Please enter a cache key', true);
        return;
    }
    
    const result = await apiCall(`/cache/${key}`, 'GET');
    
    if (result.success) {
        displayResult('cache-result', result.data);
    } else {
        displayResult('cache-result', result.data, true);
    }
}

// ==================== TODO MANAGEMENT ====================

async function createTodo() {
    const title = document.getElementById('todoTitle').value;
    const description = document.getElementById('todoDescription').value;
    const category = document.getElementById('todoCategory').value;
    const dueDate = document.getElementById('todoDueDate').value;
    
    if (!title) {
        displayResult('todo-result', 'Title is required', true);
        return;
    }
    
    const body = { title };
    if (description) body.description = description;
    if (category) body.category = category;
    if (dueDate) body.dueDate = new Date(dueDate).toISOString();
    
    const result = await apiCall('/api/v1/todo', 'POST', body);
    
    if (result.success) {
        document.getElementById('todoTitle').value = '';
        document.getElementById('todoDescription').value = '';
        document.getElementById('todoCategory').value = '';
        document.getElementById('todoDueDate').value = '';
        displayResult('todo-result', result.data);
    } else {
        displayResult('todo-result', result.data, true);
    }
}

async function getTodos() {
    const result = await apiCall('/api/v1/todo', 'GET');
    
    if (result.success) {
        displayResult('todo-result', result.data);
    } else {
        displayResult('todo-result', result.data, true);
    }
}

async function getTodoById() {
    const id = document.getElementById('todoId').value;
    
    if (!id) {
        displayResult('todo-result', 'Please enter a TODO ID', true);
        return;
    }
    
    const result = await apiCall(`/api/v1/todo/${id}`, 'GET');
    
    if (result.success) {
        displayResult('todo-result', result.data);
    } else {
        displayResult('todo-result', result.data, true);
    }
}

async function updateTodo() {
    const id = document.getElementById('updateTodoId').value;
    const title = document.getElementById('updateTitle').value;
    const isCompleted = document.getElementById('updateCompleted').checked;
    
    if (!id) {
        displayResult('todo-result', 'Please enter a TODO ID', true);
        return;
    }
    
    const body = {};
    if (title) body.title = title;
    body.isCompleted = isCompleted;
    
    const result = await apiCall(`/api/v1/todo/${id}`, 'PUT', body);
    
    if (result.success) {
        document.getElementById('updateTodoId').value = '';
        document.getElementById('updateTitle').value = '';
        document.getElementById('updateCompleted').checked = false;
        displayResult('todo-result', result.data);
    } else {
        displayResult('todo-result', result.data, true);
    }
}

async function deleteTodo() {
    const id = document.getElementById('deleteTodoId').value;
    
    if (!id) {
        displayResult('todo-result', 'Please enter a TODO ID', true);
        return;
    }
    
    if (!confirm('Are you sure you want to delete this TODO?')) {
        return;
    }
    
    const result = await apiCall(`/api/v1/todo/${id}`, 'DELETE');
    
    if (result.success) {
        document.getElementById('deleteTodoId').value = '';
        displayResult('todo-result', result.data);
    } else {
        displayResult('todo-result', result.data, true);
    }
}

// Handle Enter key in input fields
document.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') {
        const target = e.target;
        if (target.id === 'userName' || target.id === 'userEmail') {
            createUser();
        } else if (target.id === 'retrieveKey') {
            retrieveCache();
        } else if (target.id === 'todoId') {
            getTodoById();
        }
    }
});
