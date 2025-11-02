const socket = io();

const loginContainer = document.getElementById('login-container');
const chatContainer = document.getElementById('chat-container');
const loginForm = document.getElementById('login-form');
const messageForm = document.getElementById('message-form');
const messagesDiv = document.getElementById('messages');
const usernameDisplay = document.getElementById('username-display');

let username = '';

loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    
    const userId = document.getElementById('userId').value;
    const password = document.getElementById('password').value;

    try {
        const response = await fetch('/login', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ userId, password })
        });

        const data = await response.json();

        if (data.success) {
            username = data.username;
            loginContainer.style.display = 'none';
            chatContainer.classList.remove('hidden');
            chatContainer.classList.add('active');
            usernameDisplay.textContent = `Logged in as: ${username}`;
            socket.emit('join', username);
        } else {
            alert('Invalid credentials. Please try again.');
        }
    } catch (error) {
        console.error('Error:', error);
        alert('An error occurred. Please try again.');
    }
});

let mediaRecorder = null;
let audioChunks = [];
let recordingTimer = null;
let recordingTime = 0;

const voiceRecordBtn = document.getElementById('voice-record-btn');
const recordingStatus = document.getElementById('recording-status');
const recordingTimeDisplay = document.getElementById('recording-time');

voiceRecordBtn.addEventListener('click', async () => {
    if (!mediaRecorder) {
        try {
            const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
            mediaRecorder = new MediaRecorder(stream);
            
            mediaRecorder.ondataavailable = (event) => {
                audioChunks.push(event.data);
            };

            mediaRecorder.onstop = () => {
                const audioBlob = new Blob(audioChunks, { type: 'audio/wav' });
                const reader = new FileReader();
                reader.readAsDataURL(audioBlob);
                reader.onloadend = () => {
                    const base64Audio = reader.result;
                    socket.emit('chatMessage', {
                        type: 'voice',
                        content: base64Audio
                    });
                };
                audioChunks = [];
                clearInterval(recordingTimer);
                recordingTime = 0;
                recordingStatus.classList.add('hidden');
                voiceRecordBtn.classList.remove('recording');
            };

            mediaRecorder.start();
            voiceRecordBtn.classList.add('recording');
            recordingStatus.classList.remove('hidden');
            recordingTimer = setInterval(() => {
                recordingTime++;
                const minutes = Math.floor(recordingTime / 60);
                const seconds = recordingTime % 60;
                recordingTimeDisplay.textContent = `${minutes}:${seconds.toString().padStart(2, '0')}`;
            }, 1000);
        } catch (error) {
            console.error('Error accessing microphone:', error);
            alert('Unable to access microphone. Please check permissions.');
        }
    } else {
        mediaRecorder.stop();
        mediaRecorder.stream.getTracks().forEach(track => track.stop());
        mediaRecorder = null;
    }
});

messageForm.addEventListener('submit', (e) => {
    e.preventDefault();
    
    const messageInput = document.getElementById('message-input');
    const message = messageInput.value.trim();
    
    if (message) {
        socket.emit('chatMessage', {
            type: 'text',
            content: message
        });
        messageInput.value = '';
    }
});

const imageUploadBtn = document.getElementById('image-upload-btn');
const imageInput = document.getElementById('image-input');

imageUploadBtn.addEventListener('click', () => {
    imageInput.click();
});

imageInput.addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    
    // Check file type
    const allowedTypes = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'];
    if (!allowedTypes.includes(file.type)) {
        alert('Invalid file type! Only JPEG, PNG, GIF, and WebP images are allowed.');
        imageInput.value = '';
        return;
    }

    // Check file size (5MB limit)
    const maxSize = 5 * 1024 * 1024; // 5MB in bytes
    if (file.size > maxSize) {
        alert('Image size is too large! Maximum allowed size is 5MB.');
        imageInput.value = '';
        return;
    }

    // Check image dimensions
    const img = new Image();
    img.src = URL.createObjectURL(file);
    
    img.onload = () => {
        const maxDimension = 4096; // Maximum allowed dimension
        if (img.width > maxDimension || img.height > maxDimension) {
            alert('Image dimensions are too large! Maximum allowed dimension is 4096px.');
            imageInput.value = '';
            URL.revokeObjectURL(img.src);
            return;
        }

        // If all validations pass, proceed with sending the image
        const reader = new FileReader();
        reader.onload = (event) => {
            socket.emit('chatMessage', {
                type: 'image',
                content: event.target.result
            });
        };
        reader.readAsDataURL(file);
        URL.revokeObjectURL(img.src);
    };

    img.onerror = () => {
        alert('Invalid or corrupted image file!');
        imageInput.value = '';
        URL.revokeObjectURL(img.src);
    };
});

socket.on('message', (message) => {
    const messageElement = document.createElement('div');
    messageElement.classList.add('message');
    
    if (message.sender === 'System') {
        messageElement.classList.add('system-message');
        messageElement.innerHTML = `${message.content}`;
    } else {
        messageElement.classList.add(message.sender === username ? 'sent' : 'received');
        let contentHtml = '';
        
        switch(message.type) {
            case 'image':
                contentHtml = `
                    <div class="sender">${message.sender}</div>
                    <div class="image-content">
                        <img src="${message.content}" alt="Shared image">
                    </div>
                    <div class="timestamp">${new Date(message.timestamp).toLocaleTimeString()}</div>
                `;
                break;
            case 'voice':
                contentHtml = `
                    <div class="sender">${message.sender}</div>
                    <audio class="voice-player" controls>
                        <source src="${message.content}" type="audio/wav">
                        Your browser does not support the audio element.
                    </audio>
                    <div class="timestamp">${new Date(message.timestamp).toLocaleTimeString()}</div>
                `;
                break;
            default:
                contentHtml = `
                    <div class="sender">${message.sender}</div>
                    <div class="content">${message.content}</div>
                    <div class="timestamp">${new Date(message.timestamp).toLocaleTimeString()}</div>
                `;
        }
        
        messageElement.innerHTML = contentHtml;
    }
    
    messagesDiv.appendChild(messageElement);
    messagesDiv.scrollTop = messagesDiv.scrollHeight;
});

let peerConnection;
let localStream;
const videoCallBtn = document.getElementById('video-call-btn');
const endCallBtn = document.getElementById('end-call-btn');
const videoContainer = document.getElementById('video-container');
const localVideo = document.getElementById('local-video');
const remoteVideo = document.getElementById('remote-video');

const servers = {
    iceServers: [
        {
            urls: ['stun:stun1.l.google.com:19302', 'stun:stun2.l.google.com:19302']
        }
    ]
};

let receiverId = null; // Add this at the top with other variables

// Add this function to handle user selection before starting a call
async function startVideoCall() {
    const targetUser = prompt('Enter the username you want to call:');
    if (!targetUser) {
        alert('Please enter a valid username to call');
        return;
    }
    receiverId = targetUser;

    try {
        localStream = await navigator.mediaDevices.getUserMedia({
            video: true,
            audio: true
        });
        
        localVideo.srcObject = localStream;
        videoContainer.classList.remove('hidden');
        
        // Create peer connection with STUN servers
        peerConnection = new RTCPeerConnection({
            iceServers: [
                {
                    urls: [
                        'stun:stun.l.google.com:19302',
                        'stun:stun1.l.google.com:19302',
                        'stun:stun2.l.google.com:19302'
                    ]
                }
            ]
        });
        
        // Add local stream tracks to peer connection
        localStream.getTracks().forEach(track => {
            peerConnection.addTrack(track, localStream);
        });

        // Handle remote stream
        peerConnection.ontrack = (event) => {
            console.log('Remote track received');
            remoteVideo.srcObject = event.streams[0];
        };

        // Handle ICE candidate events
        peerConnection.onicecandidate = (event) => {
            if (event.candidate) {
                console.log('Sending ICE candidate');
                socket.emit('ice-candidate', {
                    candidate: event.candidate,
                    to: receiverId
                });
            }
        };

        // Monitor connection state changes
        peerConnection.onconnectionstatechange = () => {
            console.log('Connection state:', peerConnection.connectionState);
        };

        peerConnection.oniceconnectionstatechange = () => {
            console.log('ICE connection state:', peerConnection.iceConnectionState);
        };

        // Create and send offer
        const offer = await peerConnection.createOffer();
        await peerConnection.setLocalDescription(offer);
        
        socket.emit('call-user', {
            offer: offer,
            to: receiverId,
            from: username
        });
        
    } catch (error) {
        console.error('Error starting video call:', error);
        endCall();
    }
}

// Handle incoming ICE candidates
socket.on('ice-candidate', async (data) => {
    try {
        if (peerConnection) {
            await peerConnection.addIceCandidate(new RTCIceCandidate(data.candidate));
            console.log('Added ICE candidate');
        }
    } catch (error) {
        console.error('Error adding ICE candidate:', error);
    }
});

// Handle incoming call
socket.on('call-made', async (data) => {
    const acceptCall = confirm(`Incoming video call from ${data.from}. Do you want to accept?`);
    if (!acceptCall) {
        socket.emit('call-rejected', { to: data.socket });
        return;
    }

    try {
        localStream = await navigator.mediaDevices.getUserMedia({
            video: true,
            audio: true
        });
        localVideo.srcObject = localStream;
        videoContainer.classList.remove('hidden');

        peerConnection = new RTCPeerConnection({
            iceServers: [
                {
                    urls: [
                        'stun:stun.l.google.com:19302',
                        'stun:stun1.l.google.com:19302',
                        'stun:stun2.l.google.com:19302'
                    ]
                }
            ]
        });

        localStream.getTracks().forEach(track => {
            peerConnection.addTrack(track, localStream);
        });

        peerConnection.ontrack = (event) => {
            console.log('Remote track received');
            remoteVideo.srcObject = event.streams[0];
        };

        peerConnection.onicecandidate = (event) => {
            if (event.candidate) {
                socket.emit('ice-candidate', {
                    candidate: event.candidate,
                    to: data.socket
                });
            }
        };

        await peerConnection.setRemoteDescription(new RTCSessionDescription(data.offer));
        const answer = await peerConnection.createAnswer();
        await peerConnection.setLocalDescription(answer);

        socket.emit('make-answer', {
            answer: answer,
            to: data.socket
        });

        receiverId = data.socket;
    } catch (error) {
        console.error('Error accepting call:', error);
        endCall();
    }
});

// Handle call answer
socket.on('answer-made', async (data) => {
    try {
        await peerConnection.setRemoteDescription(new RTCSessionDescription(data.answer));
        console.log('Call answered, connection established');
    } catch (error) {
        console.error('Error setting remote description:', error);
    }
});

// Add call rejection handler
socket.on('call-rejected', () => {
    alert('Call was rejected');
    if (localStream) {
        localStream.getTracks().forEach(track => track.stop());
    }
    if (peerConnection) {
        peerConnection.close();
    }
    document.getElementById('video-container').classList.add('hidden');
});

videoCallBtn.addEventListener('click', startVideoCall);

endCallBtn.addEventListener('click', () => {
    if (receiverId) {
        socket.emit('end-call', { to: receiverId });
    }
    endCall();
});

function endCall() {
    if (peerConnection) {
        peerConnection.close();
        peerConnection = null;
    }
    if (localStream) {
        localStream.getTracks().forEach(track => track.stop());
        localStream = null;
    }
    
    // Reset video elements
    if (localVideo.srcObject) {
        localVideo.srcObject = null;
    }
    if (remoteVideo.srcObject) {
        remoteVideo.srcObject = null;
    }
    
    videoContainer.classList.add('hidden');
    receiverId = null;
}

socket.on('call-ended', () => {
    endCall();
});

socket.on('call-made', async (data) => {
    if (confirm('Incoming video call. Accept?')) {
        try {
            localStream = await navigator.mediaDevices.getUserMedia({
                video: true,
                audio: true
            });
            localVideo.srcObject = localStream;
            videoContainer.classList.remove('hidden');

            peerConnection = new RTCPeerConnection(servers);
            
            localStream.getTracks().forEach(track => {
                peerConnection.addTrack(track, localStream);
            });

            peerConnection.ontrack = (event) => {
                if (event.streams && event.streams[0]) {
                    remoteVideo.srcObject = event.streams[0];
                }
            };

            peerConnection.onicecandidate = (event) => {
                if (event.candidate) {
                    socket.emit('ice-candidate', {
                        candidate: event.candidate,
                        to: data.socket
                    });
                }
            };

            await peerConnection.setRemoteDescription(new RTCSessionDescription(data.offer));
            const answer = await peerConnection.createAnswer();
            await peerConnection.setLocalDescription(answer);

            socket.emit('make-answer', {
                answer: answer,
                to: data.socket
            });
            
            receiverId = data.socket;
        } catch (error) {
            console.error('Error accepting call:', error);
            alert('Could not accept call: ' + error.message);
        }
    }
});

socket.on('answer-made', async (data) => {
    try {
        await peerConnection.setRemoteDescription(new RTCSessionDescription(data.answer));
    } catch (error) {
        console.error('Error setting remote description:', error);
    }
});

socket.on('ice-candidate', async (data) => {
    try {
        await peerConnection.addIceCandidate(new RTCIceCandidate(data.candidate));
    } catch (error) {
        console.error('Error adding ICE candidate:', error);
    }
});