const mongoose = require('mongoose');

const messageSchema = new mongoose.Schema({
    sender: {
        type: String,
        required: true
    },
    content: {
        type: String,
        required: true
    },
    timestamp: {
        type: Date,
        default: Date.now
    },
    type: {
        type: String,
        enum: ['text', 'voice', 'image', 'video'],
        default: 'text'
    },
    voiceData: {
        type: String,
        default: null
    }
});

module.exports = mongoose.model('Message', messageSchema);