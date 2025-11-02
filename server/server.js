const express = require('express');
const http = require('http');
const socketio = require('socket.io');
const path = require('path');
const mongoose = require('mongoose');
const connectDB = require('./config/db');
const User = require('./models/User');
const Message = require('./models/Message');

// Set strictQuery to false to prepare for Mongoose 7
mongoose.set('strictQuery', false);

const app = express();
const server = http.createServer(app);
const io = socketio(server);

// Connect to MongoDB with better error handling
connectDB().catch(err => {
    console.error('Failed to connect to MongoDB:', err);
    process.exit(1);
});

// Add error handlers for the MongoDB connection
mongoose.connection.on('error', err => {
    console.error('MongoDB connection error:', err);
});

mongoose.connection.on('disconnected', () => {
    console.log('MongoDB disconnected');
});

// Serve static files
app.use(express.static(path.join(__dirname, '../public')));
app.use(express.json());

// Predefined user IDs
const users = [
    { userId: 'FRIEND001', username: 'Friend1', password: 'pass123' },
    { userId: 'FRIEND002', username: 'Friend2', password: 'pass123' },
    { userId: 'FRIEND003', username: 'Friend3', password: 'pass123' },
    { userId: 'FRIEND004', username: 'Friend4', password: 'pass123' },
    { userId: 'FRIEND005', username: 'Friend5', password: 'pass123' }
    
];

// Initialize users in database
async function initializeUsers() {
    try {
        for (const user of users) {
            const existingUser = await User.findOne({ userId: user.userId });
            if (!existingUser) {
                await User.create(user);
            }
        }
        console.log('Users initialized successfully');
    } catch (error) {
        console.error('Error initializing users:', error);
    }
}

initializeUsers();

// Login endpoint
app.post('/login', async (req, res) => {
    try {
        const { userId, password } = req.body;
        const user = await User.findOne({ userId, password });
        if (user) {
            res.json({ success: true, username: user.username });
        } else {
            res.json({ success: false, message: 'Invalid credentials' });
        }
    } catch (error) {
        res.status(500).json({ success: false, message: 'Server error' });
    }
});

// Socket.io connection handling
io.on('connection', (socket) => {
    console.log('New user connected');

    socket.on('join', (username) => {
        socket.username = username;
        io.emit('message', {
            sender: 'System',
            content: `${username} has joined the chat`,
            timestamp: new Date()
        });
    });

    socket.on('chatMessage', async (message) => {
        try {
            const newMessage = new Message({
                sender: socket.username,  // Make sure username is set
                content: message.content,
                type: message.type,
                voiceData: message.type === 'voice' ? message.content : null
            });
            await newMessage.save();
            
            io.emit('message', {
                sender: socket.username,
                content: message.content,
                type: message.type,
                timestamp: new Date()
            });
        } catch (error) {
            console.error('Error saving message:', error);
            // Send error back to sender
            socket.emit('messageError', {
                message: 'Failed to send message'
            });
        }
    });

    socket.on('disconnect', () => {
        if (socket.username) {
            io.emit('message', {
                sender: 'System',
                content: `${socket.username} has left the chat`,
                timestamp: new Date()
            });
        }
    });

    // Video call signaling
    socket.on('call-user', (data) => {
        io.to(data.to).emit('call-made', {
            offer: data.offer,
            socket: socket.id
        });
    });

    socket.on('make-answer', (data) => {
        io.to(data.to).emit('answer-made', {
            answer: data.answer,
            socket: socket.id
        });
    });

    socket.on('ice-candidate', (data) => {
        io.to(data.to).emit('ice-candidate', {
            candidate: data.candidate,
            socket: socket.id
        });
    });

    socket.on('end-call', (data) => {
        io.to(data.to).emit('call-ended');
    });
});

const PORT = process.env.PORT || 5000;
server.listen(PORT, () => console.log(`Server running on port ${PORT}`));