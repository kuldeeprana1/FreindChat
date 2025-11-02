// ... existing code ...

socket.on('call-user', (data) => {
    const targetSocket = userSockets[data.to];
    if (targetSocket) {
        socket.to(targetSocket).emit('call-made', {
            offer: data.offer,
            socket: socket.id,
            from: data.from
        });
    } else {
        socket.emit('call-rejected', { message: 'User is not online' });
    }
});

// ... existing code ...